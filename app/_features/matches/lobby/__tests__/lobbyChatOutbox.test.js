import { describe, expect, it } from "vitest";
import { submitChatDraft } from "../../../game/feed/chatMessages";
import { createLobbyChatOutbox, createLobbyChatSender, visibleLobbyChat } from "../lobbyChatOutbox";

function deferred() {
  let resolve, reject;
  const promise = new Promise((yes, no) => { resolve = yes; reject = no; });
  return { promise, resolve, reject };
}

const ada = { name: "Ada", emoji: "🦊", color: "green" };
const snapshot = (outbox, messages = []) => visibleLobbyChat(messages, outbox.getSnapshot());
const echo = (entry, overrides = {}) => ({ ...ada, text: entry.text, id: "server-1",
  requestId: entry.requestId, isYou: true, ...overrides });

describe("lobby chat delivery", () => {
  it("clears each draft synchronously and keeps identical sends distinct when confirmations arrive out of order", async () => {
    const outbox = createLobbyChatOutbox();
    const first = deferred(), second = deferred();
    const deliveries = [first, second];
    const posted = [];
    const send = (body) => { posted.push(body.requestId); return deliveries.shift().promise; };
    const submit = () => submitChatDraft({ draft: "  Hello  ", playerID: "self",
      sendChatMessage: (text) => outbox.send(text, ada, send) });
    expect(submit()).toEqual({ sent: true, nextDraft: "" });
    expect(submit()).toEqual({ sent: true, nextDraft: "" });
    const [a, b] = snapshot(outbox);
    expect([a.status, b.status]).toEqual(["pending", "pending"]);
    expect(a.id).not.toBe(b.id);

    expect(posted).toEqual([a.requestId]);
    // A stream echo proves the first POST committed, even if its ACK is lost.
    outbox.reconcile([echo(a)]);
    expect(posted).toEqual([a.requestId, b.requestId]);
    second.resolve({ id: "server-2" });
    await second.promise;
    expect(snapshot(outbox, [echo(a)]).map((entry) => entry.id)).toEqual([a.id, b.id]);

    const messages = [echo(a), echo(b, { id: "server-2" })];
    expect(snapshot(outbox, messages).map((entry) => entry.id)).toEqual([a.id, b.id]);
    outbox.reconcile(messages);
    first.reject(new Error("lost acknowledgement"));
    await first.promise.catch(() => {});
    expect(outbox.getSnapshot()).toEqual([]);
    expect(snapshot(outbox, messages)).toHaveLength(2);
  });

  it("retries the original request after an uncertain failure and adopts the server's confirmed row", async () => {
    const outbox = createLobbyChatOutbox();
    const first = deferred(), retry = deferred();
    const requests = [];
    const send = (request) => { requests.push(request); return (requests.length === 1 ? first : retry).promise; };
    outbox.send("Hi", ada, send, "last-seen");
    const [pending] = snapshot(outbox);
    first.reject(new Error("offline"));
    await first.promise.catch(() => {});
    expect(snapshot(outbox)[0].status).toBe("failed");
    outbox.retry(pending.requestId);
    outbox.retry(pending.requestId);
    expect(requests).toEqual([requests[0], { ...requests[0], retryAfter: "last-seen" }]);
    expect(snapshot(outbox)[0].status).toBe("pending");
    retry.resolve({ id: "committed" });
    await retry.promise;
    const messages = [echo(pending, { id: "committed", name: "Authoritative name" })];
    expect(snapshot(outbox, messages)).toEqual([expect.objectContaining({ id: pending.id, name: "Authoritative name" })]);
    outbox.reconcile(messages);
    expect(outbox.getSnapshot()).toEqual([]);
  });

  it("keeps a failed message until its own echo, even if another player sends identical text", async () => {
    const outbox = createLobbyChatOutbox();
    const attempt = deferred();
    outbox.send("Hi", ada, () => attempt.promise);
    attempt.reject(new Error("lost acknowledgement"));
    await attempt.promise.catch(() => {});
    const [entry] = snapshot(outbox);
    const other = { id: "other", name: "Guest", text: "Hi", isYou: false };
    outbox.reconcile([other]);
    expect(snapshot(outbox, [other])).toHaveLength(2);
    const messages = [other, echo(entry)];
    outbox.reconcile(messages);
    expect(snapshot(outbox, messages).map((row) => row.id)).toEqual(["other", entry.id]);
  });

  it("shows unknown delivery when the server or local history can no longer prove it is safe to retry", async () => {
    const history = Array.from({ length: 100 }, (_, i) => ({ id: String(i) }));
    const outbox = createLobbyChatOutbox();
    const transport = deferred();
    outbox.send("Hi", ada, () => transport.promise, "old");
    transport.reject(new Error("offline"));
    await transport.promise.catch(() => {});
    outbox.reconcile(history);
    const [row] = outbox.getSnapshot();
    expect(row.status).toBe("unknown");
    outbox.dismiss(row.requestId);
    expect(outbox.getSnapshot()).toEqual([]);

    const refused = deferred();
    outbox.send("Again", ada, () => refused.promise);
    refused.reject(Object.assign(new Error("Delivery unknown"), { code: "CHAT_DELIVERY_UNKNOWN" }));
    await refused.promise.catch(() => {});
    expect(outbox.getSnapshot()[0].status).toBe("unknown");
  });

  it("retires an acknowledged row when a reconnect has already skipped past its history", async () => {
    const outbox = createLobbyChatOutbox();
    const response = deferred();
    outbox.send("Hi", ada, () => response.promise, "anchor");
    response.resolve({ id: "my-accepted-id" });
    await response.promise;
    outbox.reconcile([{ id: "anchor" }]);
    expect(outbox.getSnapshot()).toHaveLength(1);
    outbox.reconcile(Array.from({ length: 100 }, (_, i) => ({ id: String(i) })));
    expect(outbox.getSnapshot()).toEqual([]);
  });

  it("cancels a queued retry when a stream echo proves it has already committed", async () => {
    const outbox = createLobbyChatOutbox();
    const first = deferred(), second = deferred();
    let attempts = 0;
    outbox.send("A", ada, () => { attempts++; return first.promise; });
    const [a] = outbox.getSnapshot();
    outbox.send("B", ada, () => second.promise);
    first.reject(new Error("offline"));
    await first.promise.catch(() => {});
    outbox.retry(a.requestId);
    outbox.reconcile([echo(a)]);
    second.resolve({ id: "b" });
    await second.promise;
    expect(attempts).toBe(1);
  });

  it("bounds local history and preserves a new draft when the outbox is full", () => {
    const outbox = createLobbyChatOutbox();
    const send = () => new Promise(() => {});
    for (let i = 0; i < 100; i++) outbox.send(String(i), ada, send);
    expect(() => outbox.send("still typing", ada, send)).toThrow();
    expect(snapshot(outbox, [{ id: "old", text: "Earlier" }])).toHaveLength(100);
  });
});

it("pins a retry to the account established for an anonymous composer", async () => {
  let current = "original-guest";
  const payloads = [];
  const send = createLobbyChatSender({
    ensureIdentity: async () => ({ account: { id: current } }),
    post: (body) => { payloads.push(body); return { id: "m" }; },
  });
  const message = { requestId: "r1", text: "Hello" };
  await send(message);
  current = "different-account";
  await send(message);
  expect(payloads.map((row) => row.accountId)).toEqual(["original-guest", "original-guest"]);
});
