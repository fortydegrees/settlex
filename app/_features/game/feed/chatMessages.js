import { moderateChat } from "../../../../lib/shared/chatModeration.js";

// The replay cursor can be before the first message in a recorded conversation.
export const isReplayChatUnavailable = (props) =>
  props?.isReplay === true && (props.replayChatUnavailable ?? !props.chatMessages?.length);

const normalizeChatPayload = (payload) => {
  if (typeof payload === "string") {
    return payload.trim();
  }

  if (
    payload &&
    typeof payload === "object" &&
    typeof payload.message === "string"
  ) {
    return payload.message.trim();
  }

  return "";
};

export const buildChatEntries = (chatMessages = []) =>
  chatMessages
    .map((message) => {
      const normalizedMessage = normalizeChatPayload(message?.payload);
      if (normalizedMessage && message?.kind === "activity") {
        return { id: message.id, kind: "activity", message: normalizedMessage };
      }
      if (!normalizedMessage || message?.sender == null) {
        return null;
      }

      return {
        id: message.id ?? `${message.sender}-${normalizedMessage}`,
        actorId: String(message.sender),
        message: normalizedMessage,
      };
    })
    .filter(Boolean);

export const submitChatDraft = ({
  draft = "",
  playerID,
  sendChatMessage,
}) => {
  const nextMessage = draft.trim();
  if (!nextMessage || playerID == null || typeof sendChatMessage !== "function") {
    return { sent: false, nextDraft: draft };
  }

  const message = moderateChat(nextMessage);
  if (message === null) return { sent: false, nextDraft: "", blockedText: draft };
  const delivery = sendChatMessage(message);
  const sent = { sent: true, nextDraft: "" };
  return delivery && typeof delivery.then === "function" ? delivery.then(() => sent) : sent;
};
