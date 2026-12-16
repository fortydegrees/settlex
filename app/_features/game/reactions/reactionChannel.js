import { isReactionPayload } from "../../../../lib/shared/avatarReactions.js";

// Reactions use the authenticated chat connection but never enter boardgame.io's
// chatMessages list. There is no backlog to replay after a mute, seek or reconnect.
export function createReactionChannel(matchID) {
  const listeners = new Set();
  function publish(sender, symbol) {
    for (const listener of listeners) listener(sender, symbol);
  }
  return {
    publish,
    subscribe(seat, show) {
      const listener = (sender, symbol) => {
        if (sender === seat) show(symbol);
      };
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    wrap(transport) {
      return (options) => transport({
        ...options,
        transportDataCallback(packet) {
          const [match, message] = packet.args;
          if (packet.type === "chat" && isReactionPayload(message?.payload)) {
            if (match === matchID) publish(message.sender, message.payload.reaction);
            return;
          }
          options.transportDataCallback(packet);
        },
      });
    },
  };
}
