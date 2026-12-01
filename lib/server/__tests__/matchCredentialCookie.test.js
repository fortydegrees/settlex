import { describe, expect, it, vi } from "vitest";
const { requestCookies } = vi.hoisted(() => ({ requestCookies: vi.fn() }));
vi.mock("next/headers", () => ({ cookies: requestCookies }));
import { writeMatchCredentialCookie, clearMatchCredentialCookie, getMatchCredentialCookieName, readMatchCredentialCookie } from "../session/matchCredentialCookie.js";

describe("match credentials from async request cookies", () => {
  it("writes a cookie only for that game and expires the old site-wide copy", () => {
    const response = new Response();
    writeMatchCredentialCookie(response, { matchID: "m1", playerID: "1", credentials: "seat-one-secret" });
    const cookies = response.headers.getSetCookie();
    expect(cookies).toEqual(expect.arrayContaining([
      expect.stringMatching(/=seat-one-secret; Path=\/g\/m1; HttpOnly;/),
      expect.stringMatching(/=; Path=\/; HttpOnly;.*Max-Age=0/),
    ]));
  });

  it("clears both current and legacy credentials when the seat leaves", () => {
    const response = new Response();
    clearMatchCredentialCookie(response, { matchID: "m1", playerID: "1" });
    const cookies = response.headers.getSetCookie();
    expect(cookies).toHaveLength(2);
    expect(cookies.every(header => header.includes("Max-Age=0"))).toBe(true);
    expect(cookies.map(header => header.match(/Path=([^;]+)/)[1]).sort()).toEqual(["/", "/g/m1"]);
  });

  it.each(["request", "injected"])("retains the matching seat credential from an async %s store", async (source) => {
    const store = new Map([[getMatchCredentialCookieName({ matchID: "m1", playerID: "1" }), { value: "seat-one-secret" }]]);
    requestCookies.mockResolvedValue(store);
    const cookieStore = source === "injected" ? Promise.resolve(store) : undefined;
    expect(await readMatchCredentialCookie({ matchID: "m1", playerID: "1", cookieStore })).toBe("seat-one-secret");
    expect(await readMatchCredentialCookie({ matchID: "m1", playerID: "0", cookieStore })).toBeNull();
  });
});
