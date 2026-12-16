import { afterEach, expect, it, vi } from "vitest";
import { appRequest, logoutCurrentAccount } from "../accountSession";

afterEach(() => vi.unstubAllGlobals());

it("passes through the match request and returns the joined seat", async () => {
  const seat = { playerID: "1", playerCredentials: "secret" };
  const fetch = vi.fn().mockResolvedValue(Response.json(seat));
  vi.stubGlobal("fetch", fetch);
  const init = {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ matchID: "m1", playerID: "1" }),
    signal: new AbortController().signal,
  };
  await expect(appRequest({ route: "/api/matches/join", init })).resolves.toEqual(seat);
  expect(fetch).toHaveBeenCalledWith("/api/matches/join", init);
});

it("preserves the server's message, code and HTTP status for match recovery", async () => {
  vi.stubGlobal("fetch", vi.fn().mockResolvedValue(Response.json(
    { error: "Seat taken", code: "SEAT_TAKEN" }, { status: 409 }
  )));
  await expect(appRequest({ route: "/api/matches/join" })).rejects.toMatchObject({
    message: "Seat taken", status: 409, code: "SEAT_TAKEN",
  });
});

it("handles an empty success, a non-JSON error and a cancelled match refresh", async () => {
  const abort = new DOMException("Cancelled", "AbortError");
  vi.stubGlobal("fetch", vi.fn()
    .mockResolvedValueOnce(new Response(null, { status: 204 }))
    .mockResolvedValueOnce(new Response("offline", { status: 502, statusText: "Bad Gateway" }))
    .mockRejectedValueOnce(abort));
  await expect(appRequest({ route: "/api/matches/leave" })).resolves.toBeNull();
  await expect(appRequest({ route: "/api/matches/m1" })).rejects.toMatchObject({
    status: 502, message: "HTTP 502 Bad Gateway",
  });
  await expect(appRequest({ route: "/api/matches/m1" })).rejects.toBe(abort);
});

it("accepts a lost logout response once the session is confirmed signed out", async () => {
  const fetch = vi.fn()
    .mockRejectedValueOnce(new TypeError("Connection lost"))
    .mockResolvedValueOnce(Response.json({ account: null, email: null }));
  vi.stubGlobal("fetch", fetch);
  await expect(logoutCurrentAccount()).resolves.toBeUndefined();
  expect(fetch).toHaveBeenNthCalledWith(2, "/api/account/me", { cache: "no-store" });
});

it.each([
  ["a guest", { account: { id: "guest" }, email: null }],
  ["a fresh login", { account: null, email: "player@example.test" }],
  ["an unreadable session", {}],
])("keeps the logout retry available for %s", async (_, session) => {
  vi.stubGlobal("fetch", vi.fn()
    .mockRejectedValueOnce(new TypeError("Connection lost"))
    .mockResolvedValueOnce(Response.json(session)));
  await expect(logoutCurrentAccount()).rejects.toThrow("Connection lost");
});
