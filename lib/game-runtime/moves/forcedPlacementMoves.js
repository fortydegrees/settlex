import { appendGameLog } from "../log/gameLog.js";
import { getRuntimeVersion } from "../runtimeVersion.js";
import {
  getBuildableEdges,
  getBuildableNodes,
  placeRoad,
  placeSettlement
} from "./buildMoves.js";
import { pickRandom } from "./randomChoice.js";

export const autoPlaceSettlement = {
  move: (context) => {
    const { G, ctx, random, log } = context;
    const playerID = context.playerID ?? ctx.currentPlayer;
    if (getRuntimeVersion(G) === 0 && !G.valids?.nodes?.length) {
      G.core.phase = ctx.phase === "placement" ? "placement" : "normal";
    }
    const nodes =
      G.valids?.nodes?.length > 0
        ? G.valids.nodes
        : getBuildableNodes(playerID, G, ctx);
    const nodeId = pickRandom(nodes, random);
    if (nodeId == null) {
      return;
    }
    appendGameLog(G, ctx, {
      type: "forced:placeSettlement",
      actorId: "system",
      data: { playerId: playerID }
    });
    log.setMetadata({ message: `auto-placing settlement at ${nodeId}` });
    placeSettlement.move(context, nodeId, { forced: true });
  }
};

export const autoPlaceRoad = {
  move: (context) => {
    const { G, ctx, random, log } = context;
    const playerID = context.playerID ?? ctx.currentPlayer;
    // Before the anchored fallback, an empty placement target list committed an empty frame.
    if (ctx.phase === "placement" && !G.valids?.edges?.length && getRuntimeVersion(G) === 0) return;
    const edges =
      G.valids?.edges?.length > 0
        ? G.valids.edges
        : getBuildableEdges(playerID, G, ctx);
    const edgeId = pickRandom(edges, random);
    if (!edgeId) {
      return;
    }
    appendGameLog(G, ctx, {
      type: "forced:placeRoad",
      actorId: "system",
      data: { playerId: playerID }
    });
    log.setMetadata({ message: `auto-placing road at ${edgeId}` });
    placeRoad.move(context, edgeId, { forced: true });
  }
};
