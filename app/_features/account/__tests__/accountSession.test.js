import { afterEach, expect, it, vi } from "vitest";
import { logoutCurrentAccount } from "../accountSession";

afterEach(() => vi.unstubAllGlobals());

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
