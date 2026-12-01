import { getLlmBotConfig } from "../../../lib/server/bots/llmConfig.js";
import { normalizeTableTalk } from "../../../lib/shared/tableTalk.js";
import { buildLlmDecision, resolveLlmDiscard } from "./decision.js";
import { buildLlmEventWindow } from "./decisionObservation.js";
import { openingSteps, playOpeningStep, resumeOpening } from "./openingPlan.js";
import { requestLlmChoice } from "./provider.js";
import {
  BASELINE_DUEL_PROTOCOL_VERSION, DUEL_PROTOCOL_VERSION, LlmDecisionError, MAX_PRIVATE_NOTE_LENGTH, MAX_TURN_STEPS
} from "./protocol.js";
import { getTurnOptions, resumeTurnPlan, selectTurnStep } from "./turnPlan.js";

const MAX_REQUESTS_PER_MATCH = 120;
const MAX_CONCURRENT_REQUESTS = 2;

export class LlmBotManager {
  #matches = new Map();
  #active = 0;
  #closed = false;

  constructor({
    logger = console,
    buildDecision = buildLlmDecision,
    getConfig = getLlmBotConfig,
    getTableChat,
    requestChoice = requestLlmChoice,
    onMoveSelected,
    protocol = DUEL_PROTOCOL_VERSION,
    maxRequestsPerMatch = MAX_REQUESTS_PER_MATCH,
    maxConcurrent = MAX_CONCURRENT_REQUESTS
  } = {}) {
    this.logger = logger;
    this.buildDecision = buildDecision;
    this.getConfig = getConfig;
    this.getTableChat = getTableChat;
    this.requestChoice = requestChoice;
    this.onMoveSelected = onMoveSelected;
    this.protocol = protocol;
    this.maxRequestsPerMatch = maxRequestsPerMatch;
    this.maxConcurrent = maxConcurrent;
  }

  async chooseMoves(state, playerID, matchID, botKey, hostedSeatCount = 1) {
    if (this.#closed) throw new LlmDecisionError("cancelled");
    const stateID = state?._stateID;
    if (matchID == null || !Number.isSafeInteger(stateID) || stateID < 0) {
      throw new LlmDecisionError("invalid-state");
    }

    matchID = String(matchID);
    playerID = String(playerID);
    let match = this.#matches.get(matchID);
    if (!match) {
      match = { requests: 0, seatRequests: new Map(), decisions: new Map() };
      this.#matches.set(matchID, match);
    }
    const previous = match.decisions.get(playerID);
    if (previous?.stateID === stateID) return previous.promise;
    if (previous && previous.stateID > stateID) throw new LlmDecisionError("stale-state");
    const protocol = typeof this.protocol === "function" ? this.protocol({ matchID, playerID, botKey }) : this.protocol;
    if (protocol !== DUEL_PROTOCOL_VERSION && protocol !== BASELINE_DUEL_PROTOCOL_VERSION) {
      throw new LlmDecisionError("invalid-protocol");
    }
    previous?.controller.abort();

    const decision = { stateID, botKey, controller: new AbortController(), observation: previous?.botKey === botKey ? previous.observation : undefined };
    const context = { matchID, playerID, stateID, botKey, protocol };
    const seatBudget = Math.floor(this.maxRequestsPerMatch / hostedSeatCount);
    decision.promise = this.#choose(state, match, context, decision, previous, seatBudget);
    match.decisions.set(playerID, decision);
    return decision.promise;
  }

  async #choose(state, match, context, decision, previous, seatBudget) {
    const { botKey, controller: { signal } } = decision;
    let usage;
    let request;
    const select = (moves, source, kind, originStateID) => {
      decision.originStateID = originStateID;
      this.onMoveSelected?.({ ...context, source, kind, originStateID });
      return moves;
    };
    try {
      const { board, position, choices, opening, discard, planning } = this.buildDecision(state, context.playerID);
      if (choices.length === 0 && !discard) return [];
      const turnOptions = getTurnOptions(position, choices);
      const pendingOpening = resumeOpening(state, context.playerID, previous, decision, choices);
      if (pendingOpening) return select(pendingOpening, "plan-continuation", "opening", previous.originStateID);
      const pendingTurn = resumeTurnPlan(previous, decision, state, context.playerID, turnOptions);
      if (pendingTurn) return select(pendingTurn, "plan-continuation", "turn", previous.originStateID);
      if (previous?.turnContinuation || previous?.continuation) {
        const kind = previous.turnContinuation ? "turn" : "opening";
        this.logger.info?.(`LLM ${kind} plan interrupted`, { ...context, originStateID: previous.originStateID });
      }
      if (choices.length === 1) {
        const [{ move, args }] = choices;
        return select([{ move, args }], "forced", null, null);
      }

      const config = this.getConfig(botKey);
      if (!config) throw new LlmDecisionError("config-unavailable");
      const seatRequests = match.seatRequests.get(context.playerID) ?? 0;
      if (match.requests >= this.maxRequestsPerMatch || seatRequests >= seatBudget) throw new LlmDecisionError("request-limit");
      if (this.#active >= this.maxConcurrent) throw new LlmDecisionError("concurrency-limit");

      let input;
      if (discard) {
        input = { board, position, discard };
      } else if (opening) {
        input = { board, position, opening };
      } else if (turnOptions && [...turnOptions.values()].some(({ event }) => event)) {
        input = { board, position, turnPlan: { maxSteps: MAX_TURN_STEPS, ...planning },
          choices: Array.from(turnOptions, ([id, { choice }]) => ({ id, label: choice.label })) };
      } else {
        input = { board, position, choices: choices.map(({ label }, index) => ({ id: `A${index + 1}`, label })) };
      }

      const enriched = context.protocol === DUEL_PROTOCOL_VERSION;
      const logLength = state.G?.gameLog?.length ?? 0;
      const { privateNote = "", seenLogLength = 0, seenChatSeq = 0 } = decision.observation ?? {};
      let chat;
      if (enriched) {
        chat = this.getTableChat?.(context.matchID, seenChatSeq, state.G?.core?.players ?? []);
        input.protocol = context.protocol;
        if (config.tableTalkStyle === "exhibition") input.tableTalkStyle = config.tableTalkStyle;
        input.position = { ...position, ...buildLlmEventWindow(state, context.playerID, seenLogLength), privateNote };
        if (chat?.messages.length) input.position.tableChat = chat.messages;
      }

      request = ++match.requests;
      match.seatRequests.set(context.playerID, seatRequests + 1);
      this.#active += 1;
      let result;
      try {
        result = await this.requestChoice(config, input, { signal });
      } finally {
        this.#active -= 1;
      }
      usage = result.usage;
      if (signal.aborted) throw new LlmDecisionError("cancelled");
      const fromModel = (moves, kind) => {
        if (enriched) {
          const tableTalk = normalizeTableTalk(result.tableTalk);
          if (tableTalk) {
            moves[0] = { ...moves[0], tableTalk };
            if (decision.turnContinuation) decision.turnContinuation.tableTalk = tableTalk;
          }
          const replacement = result.privateNote;
          decision.pendingObservation = {
            move: moves[0],
            observation: {
              privateNote: typeof replacement === "string" && replacement.length <= MAX_PRIVATE_NOTE_LENGTH
                ? replacement : privateNote,
              seenLogLength: logLength,
              seenChatSeq: chat?.lastSeq ?? seenChatSeq,
            }
          };
        }
        return select(moves, "model-first-step", kind, context.stateID);
      };
      if (discard) {
        const move = resolveLlmDiscard(discard, result.discardCounts);
        if (!move) throw new LlmDecisionError("illegal-choice");
        return fromModel([move], "discard");
      }
      if (opening) {
        const steps = openingSteps(opening, result.placements, state.ctx.playOrderPos);
        const move = playOpeningStep(steps, choices, decision);
        if (!move) throw new LlmDecisionError("illegal-choice");
        return fromModel(move, "opening");
      }
      if (input.turnPlan) {
        const move = selectTurnStep(result.actions, turnOptions, state, decision);
        if (!move) throw new LlmDecisionError("illegal-choice");
        return fromModel(move, "turn");
      }
      const selected = choices[input.choices.findIndex(({ id }) => id === result.choiceID)];
      if (!selected) throw new LlmDecisionError("illegal-choice");
      return fromModel([{ move: selected.move, args: selected.args }], "choice");
    } catch (error) {
      if (!(error instanceof LlmDecisionError)) throw new LlmDecisionError("inference-failed");
      usage ??= error.usage;
      throw error;
    } finally {
      if (request !== undefined && Number.isSafeInteger(usage?.inputTokens) && usage.inputTokens >= 0 &&
          Number.isSafeInteger(usage?.outputTokens) && usage.outputTokens >= 0) {
        this.logger.info?.("LLM decision token usage", {
          ...context,
          request,
          inputTokens: usage.inputTokens,
          outputTokens: usage.outputTokens
        });
      }
    }
  }

  confirmMoveApplied(matchID, playerID, stateID, move) {
    const decision = this.#matches.get(String(matchID))?.decisions.get(String(playerID));
    const pending = decision?.pendingObservation;
    if (!pending || decision.stateID !== stateID || pending.move !== move) return;
    decision.observation = pending.observation;
    delete decision.pendingObservation;
  }

  deleteMatch(matchID) {
    matchID = String(matchID);
    const match = this.#matches.get(matchID);
    if (!match) return;
    for (const { controller } of match.decisions.values()) controller.abort();
    this.#matches.delete(matchID);
  }

  close() {
    this.#closed = true;
    for (const matchID of this.#matches.keys()) this.deleteMatch(matchID);
  }
}
