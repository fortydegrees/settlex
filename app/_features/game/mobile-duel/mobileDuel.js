import { SQRT3 } from "../board/coordinates";
import { getPlacementInputFrame } from "../model/turnInteractionFrame";

export function isSeatedDuel({ G, ctx, playerID, isReplay }) {
  const seats = G?.core?.players;
  return !isReplay && seats?.length === 2 && ctx?.numPlayers === 2 &&
    playerID != null && seats.includes(playerID);
}

// The folded desktop hand fits at 744px. Portrait tablets can use it with
// the full-width board if the feeds float over the game. In landscape the
// open rail also needs to clear the opponent. Keep short phones compact.
export function duelHudMode(match, { width, height }) {
  if (!isSeatedDuel(match)) return null;
  if (!width || width >= 1200) return "desktop";
  if (height >= width) return width >= 744 ? "tablet" : "compact";
  return width >= 960 || (width >= 944 && height >= 700) ? "desktop" : "compact";
}

// Reuse the portrait hands in a single column beside the island. The
// board, the two hands and replay controls must agree on its exact width.
export function duelSideWidth({ width, height }) {
  if (width < 480 || width <= height || (width >= 960 && height > 540)) return 0;
  return Math.min(448, Math.max(320, Math.round(width * .44)));
}

export function getDuelLayout({ width, height }, replay = false) {
  const side = duelSideWidth({ width, height });
  const boardWidth = side ? width - side - 12 : width;
  // Reserve both hands, including the build buttons, throughout the opening.
  // The shorter command row on narrow phones leaves a little more room.
  const top = side ? (replay ? 68 : 8) : replay ? 180 : Math.min(151, 65 + width / 5);
  const bottom = side ? 8 : width <= 380 ? 200 : 210;
  // The outside port on the right sticks out half a hex further than the left pair.
  const size = Math.max(1, Math.min((boardWidth - 16) / 10.25, (height - top - bottom) / 9.8));
  return {
    containerWidth: width,
    containerHeight: height,
    size,
    center: [boardWidth / 2 - size / 3, (top + height - bottom) / 2],
  };
}

// The projected pair measures about 140 × 80 px at full scale. Leave
// 8 px to the hand and 6 px to a port before resting beside it.
export function duelDiceRest({ width, height }, { center, size }) {
  const side = duelSideWidth({ width, height });
  if (!side) return { scale: Math.max(.45, Math.min(.64, width / 680, height / 1420)) };

  const handLeft = width - side - 12;
  const space = handLeft - 8 - 6 - center[0];
  const besidePort = space - (2 * SQRT3 + .36) * size;
  const scale = Math.max(.5, Math.min(.6, width / 1500, besidePort / 140));
  // If even the smallest pair won't fit, clear the corner port and
  // number token. The narrowest boards also need to clear the end port.
  let edge = 1.4;
  if (besidePort < 70) edge = 3.6;
  if (space - 70 < (SQRT3 / 2 + .36) * size) edge = 4.9;
  const clearance = edge * size + 40 * scale + 4;
  return { scale, clearance };
}

// Use the same early handoff as Board for setup and free roads. For an
// ordinary action wait for the presented state to match the live position.
export function getDuelInput(presented, live) {
  const last = live ?? presented;
  const frame = getPlacementInputFrame(presented, live) ?? presented;
  if (presented.isReplay || last.ctx?.gameover || last.G?.core?.gameOver ||
      (last.isMultiplayer && last.isConnected === false) ||
      frame._stateID !== last._stateID || frame.playerID !== last.playerID ||
      frame.ctx?.activePlayers?.[frame.playerID] == null) return null;
  return frame;
}

export function getDuelBuild(frame, pickup) {
  if (!frame || frame.isReplay || frame.ctx.gameover) return;
  const { ctx, playerID } = frame;
  const stage = ctx.activePlayers?.[playerID];
  if (stage === "moveRobber") return { piece: "robber", move: "moveRobber" };
  if (stage === "roadBuilding") return { piece: "road", move: "placeRoadFromDevCard" };
  const paid = stage === "postRoll";
  const piece = paid ? pickup?.pieceType : ctx.phase === "placement" && stage;
  const move = { settlement: "placeSettlement", city: "placeCity", road: "placeRoad" }[piece];
  if (move) return { piece, move, paid };
}
