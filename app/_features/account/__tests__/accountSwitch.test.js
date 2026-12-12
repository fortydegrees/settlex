import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, expect, it, vi } from "vitest";
import { readLastActiveMatch, writeLastActiveMatch } from "../../matches/session/activeMatchStorage";
import { readStoredPlayerIdentity, writeStoredPlayerIdentity } from "../playerIdentityStorage";
import { useSiteAccount } from "../useSiteAccount";

vi.mock("next/navigation", () => ({ useRouter: () => ({}) }));
vi.mock("../../matches/alerts/useMatchAlerts.js", () => ({
  useMatchAlerts: () => ({ detachCurrentBrowser: async () => ({ safeToSignOut: true }) }),
}));

afterEach(() => vi.unstubAllGlobals());

it("keeps a guest’s identity and match until switching accounts confirms logout", async () => {
  const data = new Map();
  const storage = {
    getItem: (key) => data.get(key) ?? null,
    setItem: (key, value) => data.set(key, value),
    removeItem: (key) => data.delete(key),
  };
  vi.stubGlobal("window", { localStorage: storage, dispatchEvent: vi.fn() });
  const account = { id: "guest", status: "guest", currentUsername: "Guest123" };
  writeStoredPlayerIdentity(storage, { name: account.currentUsername });
  writeLastActiveMatch(storage, { matchID: "table", playerID: "0" });

  // Bind the actual confirmation action without starting page effects.
  let switchAccounts;
  function Menu() {
    switchAccounts = useSiteAccount({ initialAccount: account }).overlays.handleAccountSwitch;
    return null;
  }
  renderToStaticMarkup(createElement(Menu));
  const fetch = vi.fn()
    .mockRejectedValueOnce(new TypeError("Lost reply"))
    .mockResolvedValueOnce(Response.json({ account }))
    .mockResolvedValueOnce(Response.json({ ok: true }));
  vi.stubGlobal("fetch", fetch);

  await switchAccounts();
  expect(fetch).toHaveBeenNthCalledWith(1, "/api/account/logout", expect.objectContaining({ method: "POST" }));
  expect(readStoredPlayerIdentity(storage).name).toBe(account.currentUsername);
  expect(readLastActiveMatch(storage)?.matchID).toBe("table");

  await switchAccounts();
  expect(readStoredPlayerIdentity(storage).name).toBe("");
  expect(readLastActiveMatch(storage)).toBeNull();
});
