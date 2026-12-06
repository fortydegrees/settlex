import { INVALID_MOVE } from "boardgame.io/dist/cjs/core.js";
import {
  applyFreeRoad,
  applyKnight,
  applyMonopoly,
  applyYearOfPlenty,
  buildableEdges,
  buyDevCard as applyBuyDevCard,
  canPlayDevCard,
  playDevCard,
  validateYearOfPlentySelection
} from "@settlehex/game-core";
import { appendGameLog } from "../log/gameLog.js";
import { logAwardChanges } from "./awardLogging.js";
import {
  DEV_CARD_CHOICE_STAGE,
  ROAD_BUILDING_STAGE,
  STANDARD_RESOURCE_TYPES,
  buildAutoYearOfPlentyPayload,
  getDevCardReturnStage,
  isChoiceDevCardType,
  isDevCardChoiceStage,
  isRoadBuildingStage
} from "./devCardFlow.js";
import {
  buildChoiceDevCardPlayPayload,
  buildKnightPlayPayload,
  buildMonopolyTransfers,
  buildRoadBuildingPlayPayload,
  getAwardOwners,
  hasMaskedOpponentResources,
  storePendingKnightPlayAnimation
} from "./devCardPresentation.js";
import { maybeLogGameOver } from "./gameOver.js";
import { pickRandom } from "./randomChoice.js";
import { logResourceDistributions } from "./resourceLogging.js";
import { beginRobberMoveStage } from "./robberMoves.js";
import { setCurrentPlayerStage } from "./stageControl.js";

export const buyDevCard = {
  client: false,
  move: (context) => {
    const { G, playerID, effects } = context;
    const result = applyBuyDevCard(G.core, playerID);
    if (!result.ok) {
      console.log(`Invalid buy dev card: ${result.error}`);
      return INVALID_MOVE;
    }
    effects?.buyDevCardReveal?.({
      playerId: playerID,
      cardType: result.cardType
    });
    appendGameLog(G, context.ctx, {
      type: "dev:buy",
      actorId: playerID,
      data: { cardType: result.cardType }
    });
    maybeLogGameOver(G, context.ctx);
  }
};

const isDevCardStage = (ctx, playerID) => {
  const stage = ctx.activePlayers?.[playerID];
  return stage === "preRoll" || stage === "postRoll";
};

const finishDevCardChoice = (context, devPlay) => {
  context.G.devCardPlay = null;
  setCurrentPlayerStage(context, getDevCardReturnStage(devPlay));
};

// Older archived reducers recorded out-of-stage dev-card calls as no-op frames.
const rejectStaleDevMove = (context) => context.replayLegacyMoves ? undefined : INVALID_MOVE;

export const playDevCardStart = {
  move: (context, cardType, options) => {
    const { G, playerID, ctx, effects } = context;
    if (playerID !== ctx.currentPlayer) return INVALID_MOVE;
    if (!isDevCardStage(ctx, playerID)) return INVALID_MOVE;
    if (G.devCardPlay) return INVALID_MOVE;
    if (cardType === "victoryPoint") return INVALID_MOVE;
    if (!canPlayDevCard(G.core, playerID, cardType)) return INVALID_MOVE;

    const currentStage = ctx.activePlayers?.[playerID] ?? "postRoll";
    if (cardType === "knight") {
      const previousAwards = getAwardOwners(G.core);
      const previousKnightsPlayed =
        G.core?.playerStateById?.[playerID]?.knightsPlayed ?? 0;
      const played = playDevCard(G.core, playerID, "knight");
      if (!played.ok) {
        console.log(`Invalid play dev card: ${played.error}`);
        return INVALID_MOVE;
      }
      const result = applyKnight(G.core, playerID);
      if (!result.ok) {
        console.log(`Invalid knight: ${result.error}`);
        return INVALID_MOVE;
      }
      appendGameLog(G, ctx, {
        type: "dev:play",
        actorId: playerID,
        data: { cardType: "knight" },
        forced: options?.forced
      });
      logAwardChanges(G, ctx, previousAwards, options, effects);
      maybeLogGameOver(G, ctx);
      const startPayload = buildKnightPlayPayload({
        G,
        ctx,
        playerId: playerID,
        phase: "start",
        startedFromStage: currentStage,
        previousKnightsPlayed,
        previousLargestArmyOwnerId: previousAwards.largestArmyOwnerId
      });
      storePendingKnightPlayAnimation(G, startPayload);
      effects?.devCardPlayStarted?.(startPayload);
      G.robberReturnToStage = currentStage;
      beginRobberMoveStage(context, options);
      return;
    }

    if (cardType === "roadBuilding") {
      const player = G.core?.playerStateById?.[playerID];
      if (!player || player.roadsRemaining <= 0) return INVALID_MOVE;
      const previousRoadsRemaining = player.roadsRemaining;
      const legalEdges = buildableEdges(G.core, G.coreTopology, playerID, {
        initialPlacement: false
      });
      const pendingRoads = Math.min(2, player.roadsRemaining);
      if (legalEdges.length === 0 || pendingRoads <= 0) return INVALID_MOVE;
      const played = playDevCard(G.core, playerID, "roadBuilding");
      if (!played.ok) {
        console.log(`Invalid play dev card: ${played.error}`);
        return INVALID_MOVE;
      }
      appendGameLog(G, ctx, {
        type: "dev:play",
        actorId: playerID,
        data: { cardType: "roadBuilding" },
        forced: options?.forced
      });
      const startPayload = buildRoadBuildingPlayPayload({
        ctx,
        playerId: playerID,
        phase: "start",
        startedFromStage: currentStage,
        pendingRoads,
        previousRoadsRemaining,
        nextRoadsRemaining: player.roadsRemaining
      });
      G.devCardPlay = {
        type: "roadBuilding",
        playerId: playerID,
        pendingRoads,
        effectId: startPayload.effectId,
        startedFromStage: currentStage,
        previousRoadsRemaining
      };
      effects?.devCardPlayStarted?.(startPayload);
      setCurrentPlayerStage(context, ROAD_BUILDING_STAGE);
      return;
    }

    if (cardType === "yearOfPlenty" || cardType === "monopoly") {
      const startPayload = buildChoiceDevCardPlayPayload({
        ctx,
        playerId: playerID,
        cardType,
        phase: "start",
        startedFromStage: currentStage
      });
      G.devCardPlay = {
        type: cardType,
        playerId: playerID,
        effectId: startPayload.effectId,
        startedFromStage: currentStage
      };
      effects?.devCardPlayStarted?.(startPayload);
      setCurrentPlayerStage(context, DEV_CARD_CHOICE_STAGE);
    }
  }
};

// A player can tap twice and confirm before the first edit is acknowledged.
// Each request identifies the turn and replaces the entire private selection.
export const setDevCardSelection = {
  client: false,
  ignoreStaleStateID: true,
  redact: true,
  move: ({ G, ctx, playerID }, turn, cards) => {
    const play = G.devCardPlay;
    if (ctx.turn !== turn || !play || play.playerId !== playerID || playerID !== ctx.currentPlayer ||
        !isDevCardChoiceStage(ctx, playerID) || !Array.isArray(cards)) return INVALID_MOVE;

    if (play.type === "yearOfPlenty") {
      if (!validateYearOfPlentySelection(G.core, cards).ok) return INVALID_MOVE;
    } else if (play.type !== "monopoly" || cards.length > 1 ||
        !cards.every((card) => STANDARD_RESOURCE_TYPES.includes(card))) {
      return INVALID_MOVE;
    }
    play.selection = [...cards];
  }
};

export const confirmDevCardPlay = {
  // Resolves against the masked dev deck/hands on the client; server-only.
  client: false,
  move: (context, payload, options) => {
    const { G, playerID, ctx, effects } = context;
    const devPlay = G.devCardPlay;
    if (!devPlay || devPlay.playerId !== playerID || playerID !== ctx.currentPlayer ||
        !isDevCardChoiceStage(ctx, playerID)) return rejectStaleDevMove(context);

    let applied = { ok: false, error: "unknown" };
    let resolvePayload = null;
    if (devPlay.type === "yearOfPlenty") {
      applied = applyYearOfPlenty(G.core, playerID, payload);
      resolvePayload = buildChoiceDevCardPlayPayload({
        ctx,
        playerId: playerID,
        cardType: devPlay.type,
        phase: "resolve",
        startedFromStage: devPlay.startedFromStage,
        effectId: devPlay.effectId,
        resources: Array.isArray(payload) ? payload : []
      });
    } else if (devPlay.type === "monopoly") {
      const transfersAreKnown = !hasMaskedOpponentResources(G.core, playerID);
      const transfers = transfersAreKnown
        ? buildMonopolyTransfers(G.core, playerID, payload)
        : [];
      applied = applyMonopoly(G.core, playerID, payload);
      if (transfersAreKnown) {
        resolvePayload = buildChoiceDevCardPlayPayload({
          ctx,
          playerId: playerID,
          cardType: devPlay.type,
          phase: "resolve",
          startedFromStage: devPlay.startedFromStage,
          effectId: devPlay.effectId,
          resource: payload,
          transfers,
          totalTransferred: transfers.reduce((total, entry) => total + entry.count, 0)
        });
      }
    } else {
      return rejectStaleDevMove(context);
    }

    if (!applied.ok) {
      console.log(`Invalid dev card play: ${applied.error}`);
      return INVALID_MOVE;
    }

    const played = playDevCard(G.core, playerID, devPlay.type);
    if (!played.ok) {
      console.log(`Invalid play dev card: ${played.error}`);
      return INVALID_MOVE;
    }
    appendGameLog(G, ctx, {
      type: "dev:play",
      actorId: playerID,
      data: { cardType: devPlay.type },
      forced: options?.forced
    });
    if (devPlay.type === "yearOfPlenty") {
      logResourceDistributions(
        G,
        ctx,
        (Array.isArray(payload) ? payload : []).map((resource) => ({
          playerId: playerID,
          resource
        })),
        options
      );
    }
    if (devPlay.type === "monopoly") {
      appendGameLog(G, ctx, {
        type: "dev:monopolyResult",
        actorId: playerID,
        data: {
          resource: applied.resource,
          amountStolen: applied.amountStolen ?? 0
        },
        forced: options?.forced
      });
    }

    if (resolvePayload) {
      effects?.devCardPlayResolved?.(resolvePayload);
    }
    finishDevCardChoice(context, devPlay);
  }
};

// Older clients, bots and replays use the original state-ID-checked confirmation.
export const confirmDevCardSelection = {
  client: false,
  ignoreStaleStateID: true,
  move: (context, turn, payload) => {
    if (context.ctx.turn !== turn) return INVALID_MOVE;
    return confirmDevCardPlay.move(context, payload);
  }
};

export const autoResolveDevCard = {
  move: (context) => {
    const { G, ctx, random, log } = context;
    const devPlay = G.devCardPlay;
    if (!devPlay || devPlay.playerId !== ctx.currentPlayer ||
        !isDevCardChoiceStage(ctx, devPlay.playerId)) return rejectStaleDevMove(context);
    appendGameLog(G, ctx, {
      type: "forced:devCardResolution",
      actorId: "system",
      data: { playerId: devPlay.playerId, cardType: devPlay.type }
    });

    if (devPlay.type === "yearOfPlenty") {
      const payload = buildAutoYearOfPlentyPayload(G.core, random, devPlay.selection);
      log.setMetadata({ message: "auto-resolving Year of Plenty" });
      return confirmDevCardPlay.move(context, payload, { forced: true });
    }

    if (devPlay.type === "monopoly") {
      const choice = devPlay.selection?.[0] ?? pickRandom(STANDARD_RESOURCE_TYPES, random);
      if (!choice) return rejectStaleDevMove(context);
      log.setMetadata({ message: "auto-resolving Monopoly" });
      return confirmDevCardPlay.move(context, choice, { forced: true });
    }
    return rejectStaleDevMove(context);
  }
};

export const cancelDevCardPlay = {
  move: (context) => {
    const { G, playerID } = context;
    if (!G.devCardPlay || G.devCardPlay.playerId !== playerID ||
        isChoiceDevCardType(G.devCardPlay.type)) return rejectStaleDevMove(context);
    const devPlay = G.devCardPlay;
    G.devCardPlay = null;
    if (devPlay.type === "roadBuilding") {
      setCurrentPlayerStage(context, getDevCardReturnStage(devPlay));
    }
  }
};

export const placeRoadFromDevCard = {
  client: false,
  move: (context, edge, options) => {
    const { G, playerID, ctx, effects } = context;
    const devPlay = G.devCardPlay;
    if (!devPlay || devPlay.type !== "roadBuilding" || devPlay.playerId !== playerID ||
        !isRoadBuildingStage(ctx, playerID)) return rejectStaleDevMove(context);

    const previousAwards = getAwardOwners(G.core);
    const result = applyFreeRoad(G.core, G.coreTopology, edge, playerID);
    if (!result.ok) {
      console.log(`Invalid dev road: ${result.error}`);
      return INVALID_MOVE;
    }
    effects?.placePiece?.({
      pieceType: "road",
      id: edge,
      playerId: playerID,
      initialPlacement: ctx.phase === "placement"
    });
    appendGameLog(G, ctx, {
      type: "build:road",
      actorId: playerID,
      data: { edgeId: edge, free: true, via: "devCard" },
      forced: options?.forced
    });
    logAwardChanges(G, ctx, previousAwards, options, effects);
    maybeLogGameOver(G, ctx);

    devPlay.pendingRoads -= 1;
    const remainingLegalEdges = buildableEdges(G.core, G.coreTopology, playerID, {
      initialPlacement: false
    });
    if (devPlay.pendingRoads <= 0 || remainingLegalEdges.length === 0) {
      effects?.devCardPlayResolved?.(
        buildRoadBuildingPlayPayload({
          ctx,
          playerId: playerID,
          phase: "resolve",
          startedFromStage: devPlay.startedFromStage,
          pendingRoads: devPlay.pendingRoads,
          previousRoadsRemaining: devPlay.previousRoadsRemaining,
          nextRoadsRemaining:
            G.core?.playerStateById?.[playerID]?.roadsRemaining ?? null,
          effectId: devPlay.effectId
        })
      );
      G.devCardPlay = null;
      setCurrentPlayerStage(context, getDevCardReturnStage(devPlay));
    }
  }
};

export const autoPlaceRoadFromDevCard = {
  move: (context) => {
    const { G, ctx, random, log } = context;
    const playerID = context.playerID ?? ctx.currentPlayer;
    const devPlay = G.devCardPlay;
    if (!devPlay || devPlay.type !== "roadBuilding" || devPlay.playerId !== playerID ||
        !isRoadBuildingStage(ctx, playerID)) return rejectStaleDevMove(context);

    const edgeId = pickRandom(
      buildableEdges(G.core, G.coreTopology, playerID, {
        initialPlacement: false
      }),
      random
    );
    if (!edgeId) return rejectStaleDevMove(context);

    appendGameLog(G, ctx, {
      type: "forced:placeRoad",
      actorId: "system",
      data: { playerId: playerID, via: "devCard" }
    });
    log?.setMetadata?.({ message: `auto-placing free road at ${edgeId}` });
    return placeRoadFromDevCard.move(context, edgeId, { forced: true });
  }
};
