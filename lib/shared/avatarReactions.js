// This order is also the layout of the two five-button rows in the game.
export const AVATAR_REACTIONS = Object.freeze([
  "👀", "😂", "💀", "😭", "😠",
  "👍", "👎", "🤝", "🙏", "👏",
]);

export function isReactionPayload(payload) {
  return payload != null && typeof payload === "object" &&
    Object.getPrototypeOf(payload) === Object.prototype &&
    Object.keys(payload).length === 1 && Object.hasOwn(payload, "reaction") &&
    AVATAR_REACTIONS.includes(payload.reaction);
}
