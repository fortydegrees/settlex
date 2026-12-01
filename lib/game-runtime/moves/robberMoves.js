import { INVALID_MOVE } from "boardgame.io/dist/cjs/core.js";
import {
  applyMoveRobber,
  canPlaceRobber,
  getRobberStealTargets,
  getRobberVictims,
  TileTypes
} from "@settlehex/game-core";
import { appendGameLog } from "../log/gameLog.js";
import { getRuntimeVersion } from "../runtimeVersion.js";
import { emitPendingDevCardPlayResolved } from "./devCardPresentation.js";
import { pickRandom } from "./randomChoice.js";
import { setCurrentPlayerStage } from "./stageControl.js";

const getTileLogData = (G, tileId) => {
  const tile = G?.tiles?.find((entry) => String(entry?.tile?.id) === String(tileId));
  return {
    tileId,
    tileResource: tile?.tile?.resource ?? null,
    tileNumber: tile?.tile?.number ?? null
  };
};

const getRobberCandidateTileIds = (G) => {
  const tiles = G?.tiles ?? [];
  return tiles
    .filter((tile) => tile.type === TileTypes.LAND)
    .map((tile) => tile.tile.id)
    .filter((tileId) => tileId !== G.core?.robberTileId)
    .filter((tileId) => canPlaceRobber(G.core, G.coreTopology, tileId));
};

const getRobberReturnStage = (context) =>
  context.G.robberReturnToStage ||
  context.ctx.activePlayers?.[context.ctx.currentPlayer]?.returnTo ||
  "postRoll";

const finishRobberResolution = (context) => {
  const { G } = context;
  const returnTo = getRobberReturnStage(context);
  if (G.core) {
    G.core.turn.phase = returnTo === "preRoll" ? "preRoll" : "postRoll";
  }
  G.robberReturnToStage = null;
  setCurrentPlayerStage(context, returnTo);
  emitPendingDevCardPlayResolved(context);
  return returnTo;
};

const skipRobberMoveNoValidTile = (context, options) => {
  const { G, ctx } = context;
  appendGameLog(G, ctx, {
    type: "robber:skip",
    actorId: ctx.currentPlayer,
    data: { reason: "no-valid-tile" },
    forced: options?.forced
  });
  return finishRobberResolution(context);
};

export const beginRobberMoveStage = (context, options) => {
  const { G } = context;
  if (getRobberCandidateTileIds(G).length === 0) {
    skipRobberMoveNoValidTile(context, options);
    return false;
  }
  G.core.turn.phase = "robberMove";
  setCurrentPlayerStage(context, "moveRobber");
  return true;
};

const resolveRobberMove = (context, tileId, stolenCardIndex, victimId, forced, effectSuffix) => {
  const { G, ctx, effects } = context;
  const actorId = ctx.currentPlayer;
  const fromTileId = G.core.robberTileId;
  const result = applyMoveRobber(G.core, G.coreTopology, tileId, actorId, stolenCardIndex, victimId);
  if (!result.ok) {
    console.log(`Invalid robber placement on tile ${tileId}: ${result.error}`);
    return INVALID_MOVE;
  }

  appendGameLog(G, ctx, {
    type: "robber:move", actorId, data: getTileLogData(G, tileId), forced
  });
  effects?.robberMove?.({
    effectId: `robber:move:${actorId}:${fromTileId}:${tileId}:turn-${ctx.turn ?? "unknown"}${effectSuffix}`,
    actorId,
    fromTileId,
    toTileId: tileId,
    forced: Boolean(forced)
  });

  if (result.steal) {
    appendGameLog(G, ctx, { type: "robber:steal", actorId, data: result.steal, forced });
    effects?.robberSteal?.({
      effectId: `robber:steal:${actorId}:${result.steal.victimId}:turn-${ctx.turn ?? "unknown"}${effectSuffix}`,
      thiefId: actorId,
      victimId: result.steal.victimId
    });
  }

  finishRobberResolution(context);
};

export const moveRobber = {
  // Steals from masked opponent hands on the client; server-only.
  client: false,
  move: (context, tileId, options) => {
    const { G, ctx, random } = context;
    let victimId = options?.victimId;
    // Older games ignored the options' victim when the move already had a unique outcome.
    if (victimId !== undefined && getRuntimeVersion(G) === 0 &&
        getRobberStealTargets(G.core, G.coreTopology, tileId, ctx.currentPlayer).length <= 1) {
      victimId = undefined;
    }
    return resolveRobberMove(context, tileId, random.Number(), victimId, options?.forced, "");
  }
};

export const autoMoveRobber = {
  move: (context) => {
    const { G, ctx, random, log } = context;
    const tileId = pickRandom(getRobberCandidateTileIds(G), random);
    if (tileId == null) {
      log?.setMetadata?.({ message: "auto-robber: no valid tile, skipping" });
      skipRobberMoveNoValidTile(context, { forced: true });
      return;
    }
    const stolenCardIndex = random?.Number ? random.Number() : 0;
    const targets = getRobberStealTargets(G.core, G.coreTopology, tileId, ctx.currentPlayer);
    appendGameLog(G, ctx, {
      type: "forced:moveRobber",
      actorId: "system",
      data: { playerId: ctx.currentPlayer }
    });
    let victimId;
    if (targets.length > 1) {
      // Keep the seeded choice for existing games whenever it selected a valid victim.
      const adjacent = getRobberVictims(G.core, G.coreTopology, tileId, ctx.currentPlayer);
      const firstPick = pickRandom(adjacent, random);
      // The original timeout committed this marker and its RNG draws, leaving the robber pending.
      if (!targets.includes(firstPick) && getRuntimeVersion(G) === 0) return;
      victimId = targets.includes(firstPick) ? firstPick : pickRandom(targets, random);
    }

    log.setMetadata({ message: `auto-moving robber to ${tileId}` });
    return resolveRobberMove(context, tileId, stolenCardIndex, victimId, true, ":forced");
  }
};
