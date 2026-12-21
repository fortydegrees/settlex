import { maskGameLogEntries } from "../../../lib/game-runtime/log/gameLogPrivacy.js";
import { DEV_CARD_TEXT } from "../../../lib/shared/devCardText.js";
import { formatLogEntryText } from "../../../lib/shared/gameText.js";
import { getLogLineIcon } from "../game/feed/gameLogGroups.js";

// A revealed review can count the cards held at each position. Never apply a
// final hand retrospectively, or imply full scores when a recording lacks it.
export function getRevealedScores(timeline) {
  const scores = [];
  for (const sample of timeline.scoreSeries) {
    const seats = timeline.events[sample.eventIndex]?.state?.G?.core?.playerStateById;
    const scoresByPlayerId = { ...sample.scoresByPlayerId };
    for (const { id } of timeline.players) {
      const cards = seats?.[id]?.devCards;
      if (!Array.isArray(cards) || !Number.isFinite(scoresByPlayerId[id]) ||
        cards.some(card => !Object.hasOwn(DEV_CARD_TEXT, card))) return null;
      scoresByPlayerId[id] += cards.filter((card) => card === "victoryPoint").length;
    }
    scores.push({ ...sample, scoresByPlayerId });
  }
  return scores;
}

export function getMomentIcon(moment) {
  if (moment.kind === "longestRoad" || moment.kind === "largestArmy") return { kind: "award", award: moment.kind };
  if (moment.kind === "monopoly") return { kind: "devCard", cardType: "monopoly" };
  if (moment.cardType) return { kind: "devCard", cardType: moment.cardType };
  return { kind: "piece", piece: moment.pieceType ?? "city", playerId: moment.playerId };
}

const cardCount = (resources) => Object.values(resources ?? {}).reduce((n, value) => n + Number(value), 0);
const capitalize = (text) => text.charAt(0).toUpperCase() + text.slice(1);

function shortAction(entry, actor, detail) {
  const { type, data = {} } = entry;
  if (type === "discard" || type === "resource:gain") {
    const count = cardCount(data.resources);
    return `${type === "discard" ? "Discarded" : "Received"} ${count} card${count === 1 ? "" : "s"}`;
  }
  if (type === "roll") return `Rolled ${data.total ?? data.dice?.reduce((a, b) => a + b, 0) ?? "dice"}`;
  if (type === "game:over") return data.winnerId != null || actor ? "Won the game" : "Game ended";
  if (type === "turn:end") return actor ? "Ended turn" : "End of turn";
  if (type === "resource:shortage") return "Bank shortage";
  if (type === "trade:maritime") return "Traded with the bank";
  if (type === "table:talk") return "Sent a message";
  return capitalize(actor && detail.startsWith(actor + " ") ? detail.slice(actor.length + 1) : detail);
}

export function describeReplayEvent({ event, playerMap, perspectiveId, revealAllHands, moments = [] }) {
  const moment = moments.find((item) => item.eventIndex === event?.eventIndex);
  if (moment) return {
    playerId: moment.playerId, icon: getMomentIcon(moment), detail: moment.title,
    text: capitalize(moment.description ?? moment.title),
    compact: {
      largestArmy: "Largest Army", longestRoad: "Longest Road", firstCity: "First city",
      winningBuild: `Winning ${moment.pieceType}`, winningPurchase: "Winning card", monopoly: "Monopoly",
    }[moment.kind],
  };
  const raw = event?.logEntry;
  if (raw?.type === "turn:end" && event.eventIndex === 0 && !event.displayTurn) {
    return { text: "Initial setup", detail: "Initial setup" };
  }
  if (!raw) {
    const finished = event?.state?.ctx?.gameover || event?.state?.G?.core?.gameOver;
    const text = finished ? "Match finished" : event?.eventIndex === 0 ? "Initial setup"
      : (!revealAllHands && event?.annotation) || event?.label === "Observed state update" ? "Board updated"
        : event?.label ?? "Initial setup";
    return { text, detail: text };
  }
  const entry = revealAllHands ? raw : maskGameLogEntries([raw], perspectiveId)[0];
  const playerId = entry.type === "game:over" ? entry.data?.winnerId ?? entry.actorId : entry.actorId;
  const detail = formatLogEntryText(entry, playerMap);
  const text = shortAction(entry, playerMap[playerId]?.name, detail) || "Board updated";
  const compact = {
    "build:settlement": "Settlement", "build:city": "City", "build:road": "Road",
    "robber:move": "Moved robber", "robber:steal": "Stole a card",
    "trade:maritime": "Bank trade", "dev:buy": "Bought card",
    "resource:gain": `Received ${cardCount(entry.data?.resources)}`,
    discard: `Discarded ${cardCount(entry.data?.resources)}`,
  }[entry.type];
  const icon = entry.type === "game:over" || entry.type === "turn:end" ? null : getLogLineIcon(entry);
  return { playerId, icon, detail: detail || text, text, compact };
}
