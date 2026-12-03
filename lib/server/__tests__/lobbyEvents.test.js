import { EventEmitter } from "node:events";
import { describe, expect, it, vi } from "vitest";
import { createLobbyEventHub } from "../lobbies/lobbyEvents.js";

// A stand-in for a pg client: queries are recorded, notifications are emitted.
const fakeClient = () => {
  const client = new EventEmitter();
  client.queries = [];
  client.query = vi.fn(async (sql) => client.queries.push(sql));
  client.release = vi.fn();
  return client;
};

const hubWith = (clients) => {
  const timers = [];
  const hub = createLobbyEventHub({
    connect: vi.fn(async () => clients.shift()),
    channel: "lobby_test",
    logger: { warn: () => {} },
    setTimer: (fn) => timers.push(fn),
    clearTimer: () => {},
  });
  return { hub, timers };
};

describe("lobby event hub", () => {
  it("tells only the listeners of the lobby that changed", async () => {
    const client = fakeClient();
    const { hub } = hubWith([client]);
    const mine = vi.fn();
    const other = vi.fn();
    hub.subscribe("lobby-a", mine);
    hub.subscribe("lobby-b", other);
    await hub.ready();

    expect(client.queries).toEqual(["LISTEN lobby_test"]);
    client.emit("notification", { channel: "lobby_test", payload: "lobby-a" });
    client.emit("notification", { channel: "elsewhere", payload: "lobby-a" });

    expect(mine).toHaveBeenCalledTimes(1);
    expect(other).not.toHaveBeenCalled();
  });

  it("gives the connection back once nobody is watching", async () => {
    const client = fakeClient();
    const { hub } = hubWith([client]);
    const stop = hub.subscribe("lobby-a", () => {});
    await hub.ready();
    stop();
    await vi.waitFor(() => expect(client.release).toHaveBeenCalled());
    expect(client.queries).toContain("UNLISTEN lobby_test");
    expect(hub.listening).toBe(false);
  });

  it("reconnects after a lost connection and has every listener re-read", async () => {
    const first = fakeClient();
    const second = fakeClient();
    const { hub, timers } = hubWith([first, second]);
    const listener = vi.fn();
    hub.subscribe("lobby-a", listener);
    await hub.ready();

    first.emit("error", new Error("connection reset"));
    expect(hub.listening).toBe(false);
    expect(timers).toHaveLength(1);

    timers[0]();
    await vi.waitFor(() => expect(hub.listening).toBe(true));
    // Changes made while it was down were never delivered, so look again.
    expect(listener).toHaveBeenCalledTimes(1);
    second.emit("notification", { channel: "lobby_test", payload: "lobby-a" });
    expect(listener).toHaveBeenCalledTimes(2);
  });
});
