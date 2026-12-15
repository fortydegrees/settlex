// A soft click when someone else's chat message arrives. Messages already
// there when the game opens stay silent, your own messages stay silent, and
// a quick run of messages makes one click: after a click, more messages are
// silent until CHAT_CUE_QUIET_MS has passed.
export const CHAT_CUE_QUIET_MS = 3000;

const messageKey = (message) =>
  message?.id ?? `${message?.sender}-${JSON.stringify(message?.payload)}`;

export function getChatMessageCueDecision({
  chatMessages = [],
  playerID,
  muted,
  now,
  prevState
} = {}) {
  const seen = new Set(chatMessages.map(messageKey));
  if (!prevState) {
    return { play: false, nextState: { seen, lastPlayedAt: null } };
  }

  const incoming = chatMessages.some(
    (message) =>
      !prevState.seen.has(messageKey(message)) &&
      !muted?.has(String(message?.sender)) &&
      (playerID == null || String(message?.sender) !== String(playerID))
  );
  const quiet =
    prevState.lastPlayedAt == null || now - prevState.lastPlayedAt >= CHAT_CUE_QUIET_MS;
  const play = incoming && quiet;

  return {
    play,
    nextState: { seen, lastPlayedAt: play ? now : prevState.lastPlayedAt }
  };
}
