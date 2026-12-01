import { normalizeTableTalk } from "../../lib/shared/tableTalk.js";

const normalizePayloadMessage = (payload) => {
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

export const DEFAULT_MAX_CHAT_MESSAGES_PER_MATCH = 500;
export const DEFAULT_MAX_CHAT_TEXT_LENGTH = 500;

export class MatchChatStore {
  constructor({
    maxMessagesPerMatch = DEFAULT_MAX_CHAT_MESSAGES_PER_MATCH,
    maxTextLength = DEFAULT_MAX_CHAT_TEXT_LENGTH
  } = {}) {
    this.messagesByMatch = new Map();
    this.maxMessagesPerMatch = maxMessagesPerMatch;
    this.maxTextLength = maxTextLength;
  }

  onChatMessage(matchID, rawMessage) {
    if (!matchID || rawMessage?.sender == null) {
      return null;
    }

    const messageText = normalizePayloadMessage(rawMessage.payload);
    if (!messageText || messageText.length > this.maxTextLength) {
      return null;
    }

    const existing = this.messagesByMatch.get(matchID) ?? [];
    // Every stored message becomes an archive row; keep a match's transcript bounded.
    if (existing.length >= this.maxMessagesPerMatch) {
      return null;
    }
    const nextMessage = {
      id: rawMessage.id ?? `${matchID}-chat-${existing.length + 1}`,
      seq: existing.length + 1,
      actorId: String(rawMessage.sender),
      messageText,
      createdAt: new Date().toISOString(),
    };

    this.messagesByMatch.set(matchID, [...existing, nextMessage]);
    return nextMessage;
  }

  getMessages(matchID) {
    return (this.messagesByMatch.get(matchID) ?? []).map((message) => ({
      ...message,
    }));
  }

  getTableChat(matchID, afterSeq, seats) {
    const rows = this.messagesByMatch.get(matchID) ?? [];
    const messages = [];
    // Bound public chat separately from the game log. Only seated players take part.
    for (let index = rows.length - 1; index >= afterSeq && messages.length < 24; index--) {
      const { actorId, messageText } = rows[index];
      const text = normalizeTableTalk(messageText);
      if (text && seats.includes(actorId)) messages.push({ actorId, text });
    }
    return { messages: messages.reverse(), lastSeq: rows.length };
  }

  clear(matchID) {
    this.messagesByMatch.delete(matchID);
  }
}
