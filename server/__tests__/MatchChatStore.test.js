import fs from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { describe, expect, it, vi } from "vitest";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const repoRoot = path.resolve(__dirname, "..", "..");
const modulePath = path.join(repoRoot, "server", "chat", "MatchChatStore.js");

const loadMatchChatStore = async () => {
  expect(fs.existsSync(modulePath)).toBe(true);
  const href = pathToFileURL(modulePath).href;
  const importedModule = await import(`${href}?t=${Date.now()}`);
  return importedModule.MatchChatStore;
};

describe("MatchChatStore", () => {
  it("anchors chat to the server's normal turns independently of placement or sender input", async () => {
    const MatchChatStore = await loadMatchChatStore();
    const store = new MatchChatStore();
    const message = { sender: "0", payload: "Hi", turn: 99 };
    const gameLog = [{ phase: "placement", type: "turn:end" }];
    const say = phase => store.onChatMessage("m", message, { G: { gameLog }, ctx: { phase } }).turn;
    expect(say("placement")).toBe(0);
    expect(say("main")).toBe(1);
    gameLog.push({ phase: "main", type: "roll" }, { phase: "main", type: "turn:end" });
    expect(say("main")).toBe(2);
  });

  it("projects bounded public player messages without sender metadata or spectator chat", async () => {
    const MatchChatStore = await loadMatchChatStore();
    const store = new MatchChatStore();
    store.onChatMessage("m", { sender: "1", payload: "Already read" });
    store.onChatMessage("m", { sender: "spectator", payload: "Unseated" });
    store.onChatMessage("m", { sender: "0", payload: "  Your  ore? " });
    store.onChatMessage("other", { sender: "0", payload: "Wrong match" });
    expect(store.getTableChat("m", 1, ["0", "1"])).toEqual({
      messages: [{ actorId: "0", text: "Your ore?" }], lastSeq: 3
    });
  });

  it("normalizes bgio chat payloads into retained archive rows", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-04-08T13:10:00.000Z"));

    const MatchChatStore = await loadMatchChatStore();
    const store = new MatchChatStore();

    store.onChatMessage("m1", {
      id: "chat_1",
      sender: "0",
      payload: { message: " gg " },
    });

    expect(store.getMessages("m1")).toEqual([
      {
        id: "chat_1",
        seq: 1,
        actorId: "0",
        messageText: "gg",
        turn: null,
        createdAt: "2026-04-08T13:10:00.000Z",
      },
    ]);

    vi.useRealTimers();
  });

  it("stops storing once a match reaches its message cap", async () => {
    const MatchChatStore = await loadMatchChatStore();
    const store = new MatchChatStore({ maxMessagesPerMatch: 3 });

    for (let index = 0; index < 10; index += 1) {
      store.onChatMessage("m1", { id: `c${index}`, sender: "0", payload: `message ${index}` });
    }

    expect(store.getMessages("m1").map((message) => message.id)).toEqual(["c0", "c1", "c2"]);
  });

  it("ignores a message longer than the text limit", async () => {
    const MatchChatStore = await loadMatchChatStore();
    const store = new MatchChatStore({ maxTextLength: 20 });

    expect(store.onChatMessage("m1", { id: "long", sender: "0", payload: "x".repeat(21) })).toBeNull();
    expect(store.onChatMessage("m1", { id: "ok", sender: "0", payload: "x".repeat(20) })).not.toBeNull();
    expect(store.getMessages("m1")).toHaveLength(1);
  });
});
