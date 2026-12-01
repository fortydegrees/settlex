import { applyMaritimeTradeBatch } from "@settlehex/game-core";
import { INVALID_MOVE } from "boardgame.io/dist/cjs/core.js";
import { appendGameLog } from "../log/gameLog.js";
import { countResources } from "./resourceCounts.js";

export const maritimeTrade = {
  client: false,
  move: (context, trade) => {
    const { G, playerID, ctx, effects } = context;

    const receive = Array.isArray(trade?.receive)
      ? trade.receive
      : trade?.receive
        ? [trade.receive]
        : [];

    if (!trade || !Array.isArray(trade.give) || receive.length === 0) {
      console.log("Invalid trade format");
      return INVALID_MOVE;
    }

    const result = applyMaritimeTradeBatch(G.core, G.coreTopology, playerID, {
      give: trade.give,
      receive
    });

    if (!result.ok) {
      console.log(`Invalid maritime trade: ${result.error}`);
      return INVALID_MOVE;
    }
    appendGameLog(G, context.ctx, {
      type: "trade:maritime",
      actorId: playerID,
      data: {
        give: countResources(trade.give),
        receive: countResources(receive)
      }
    });
    effects?.maritimeTrade?.({
      effectId: `trade:maritime:${playerID}:turn-${ctx?.turn ?? "unknown"}:log-${G.gameLogSeq}`,
      playerId: playerID,
      give: [...trade.give],
      receive: [...receive]
    });
  }
};
