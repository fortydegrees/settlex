import { canRetryLobbyChat, LOBBY_HISTORY_LIMIT } from "../../../../lib/shared/lobbyState.js";

const localKey = (requestId) => `sending-${requestId}`;

function unconfirmed(messages, outbox) {
  if (!outbox.length) return outbox;
  const own = messages.filter((message) => message.isYou);
  const requests = new Set(own.map((message) => message.requestId));
  const ids = new Set(own.map((message) => message.id));
  const remaining = [];
  for (const row of outbox) {
    if (requests.has(row.requestId) || ids.has(row.serverId)) continue;
    if (row.status === "sent" || row.status === "failed") {
      if (!canRetryLobbyChat(messages, row.afterId)) {
        if (row.status === "failed") remaining.push({ ...row, status: "unknown" });
        continue;
      }
    }
    remaining.push(row);
  }
  return remaining;
}

export function visibleLobbyChat(messages, outbox) {
  const confirmed = messages.map((entry) => entry.isYou && entry.requestId
    ? { ...entry, id: localKey(entry.requestId) } : entry);
  return [...confirmed, ...unconfirmed(messages, outbox)].slice(-LOBBY_HISTORY_LIMIT);
}

// Every retry keeps the first sender, even if the browser cookie later changes.
export function createLobbyChatSender({ accountId, ensureIdentity, post }) {
  let senderId = accountId;
  return async (message) => {
    senderId ??= (await ensureIdentity())?.account?.id;
    if (!senderId) throw new Error("Couldn't confirm your account.");
    return post({ ...message, accountId: senderId });
  };
}

export function createLobbyChatOutbox() {
  let rows = [];
  const listeners = new Set();
  const publish = (next) => {
    rows = next;
    for (const listener of listeners) listener();
  };
  const patch = (requestId, changes) => {
    if (rows.some((row) => row.requestId === requestId)) {
      publish(rows.map((row) => row.requestId === requestId ? { ...row, ...changes } : row));
    }
  };

  // Issue writes in submission order. Either the response or the sender's
  // stream echo can release the next write if the other channel is delayed.
  let queue = [];
  let active = null;
  function finish(attempt) {
    if (active !== attempt) return;
    active = null;
    void sendNext();
  }
  async function sendNext() {
    if (active || !queue.length) return;
    const attempt = queue.shift();
    active = attempt;
    const { entry, retry } = attempt;
    const { requestId, text } = entry;
    try {
      const result = await entry.send({ requestId, text, ...(retry ? { retryAfter: entry.afterId } : {}) });
      if (!result?.id) throw new Error("The lobby did not confirm the message.");
      patch(requestId, { status: "sent", serverId: result.id });
    } catch (error) {
      patch(requestId, { status: error?.code === "CHAT_DELIVERY_UNKNOWN" ? "unknown" : "failed", error: error?.message });
    } finally {
      finish(attempt);
    }
  }
  const enqueue = (entry, retry = false) => {
    queue.push({ entry, retry });
    void sendNext();
  };

  return {
    getSnapshot: () => rows,
    subscribe: (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    send(text, author, send, afterId = null) {
      if (rows.length >= LOBBY_HISTORY_LIMIT) {
        throw new Error("Too many messages awaiting confirmation. Try again once they have synced.");
      }
      const requestId = crypto.randomUUID();
      const entry = { ...author, isYou: true, text, id: localKey(requestId), requestId, status: "pending", send, afterId };
      publish([...rows, entry]);
      // The shared composer can immediately clear the submitted draft.
      enqueue(entry);
    },
    retry(requestId) {
      const entry = rows.find((row) => row.requestId === requestId);
      if (entry?.status !== "failed") return;
      patch(requestId, { status: "pending", error: null });
      enqueue(entry, true);
    },
    dismiss(requestId) {
      publish(rows.filter((row) => row.requestId !== requestId || row.status !== "unknown"));
    },
    reconcile(messages) {
      const next = unconfirmed(messages, rows);
      if (next.length !== rows.length) {
        const remaining = new Set(next.map((row) => row.requestId));
        queue = queue.filter(({ entry }) => remaining.has(entry.requestId));
      }
      if (next.length !== rows.length || next.some((row, index) => row !== rows[index])) publish(next);
      if (active && !next.some((row) => row.requestId === active.entry.requestId)) finish(active);
    },
  };
}
