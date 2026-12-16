import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, expect, it, vi } from "vitest";
import { readLastActiveMatch, writeLastActiveMatch } from "../../matches/session/activeMatchStorage";
import { finishReturningLogin, useSiteAccount } from "../useSiteAccount";
import { authClient } from "../../../../lib/client/authClient";

vi.mock("../../../../lib/client/authClient", () => ({
  authClient: { signIn: { social: vi.fn() } },
}));
vi.mock("next/navigation", () => ({ useRouter: () => ({}) }));
vi.mock("../../matches/alerts/useMatchAlerts.js", () => ({
  useMatchAlerts: () => ({ refresh: vi.fn(), detachCurrentBrowser: async () => ({ safeToSignOut: true }) }),
}));

afterEach(() => vi.unstubAllGlobals());

it("confirms the player only for a login link with no game waiting", () => {
  const player = { id: "saved", currentUsername: "Ada", avatarEmoji: "😀" };
  const welcome = vi.fn();
  const pendingSearch = vi.fn();
  finishReturningLogin(player, { fromLink: false, welcome });
  expect(welcome).not.toHaveBeenCalled();
  finishReturningLogin(player, { fromLink: true, pendingSearch, welcome });
  expect(pendingSearch).toHaveBeenCalledWith(player);
  expect(welcome).not.toHaveBeenCalled();
  finishReturningLogin(player, { fromLink: true, welcome });
  expect(welcome).toHaveBeenCalledWith(player);
});

it.each(["google", "discord"])("returns %s players to the same page and reserves setup for new players", async (provider) => {
  const href = "https://settlehex.test/lobbies?filter=open";
  const location = { href, assign: vi.fn() };
  vi.stubGlobal("window", { location });
  authClient.signIn.social.mockResolvedValueOnce({ data: { url: "https://provider.test/" } });
  let signIn;
  function Menu() {
    signIn = useSiteAccount().actions.signInWithProvider;
    return null;
  }
  renderToStaticMarkup(createElement(Menu));
  await signIn(provider);
  expect(authClient.signIn.social).toHaveBeenLastCalledWith(expect.objectContaining({
    provider, callbackURL: href, newUserCallbackURL: href + "&setupProfile=1",
  }));
  expect(location.assign).toHaveBeenCalledWith("https://provider.test/");
});

function bindAccount(options) {
  let account;
  function Menu() {
    account = useSiteAccount(options);
    return null;
  }
  renderToStaticMarkup(createElement(Menu));
  return account;
}

it("uses the restored account without saving a second lobby profile", async () => {
  const account = { id: "guest", status: "guest", currentUsername: "Ada", avatarEmoji: "😀", avatarColor: "blue" };
  const storage = { getItem: () => null, setItem: vi.fn(), removeItem: vi.fn() };
  vi.stubGlobal("window", { localStorage: storage });
  vi.stubGlobal("fetch", vi.fn().mockResolvedValue(Response.json({ account })));

  const menu = bindAccount({ initialAccount: account });
  await expect(menu.ensureGeneratedGuestAccount()).resolves.toEqual(account);
  expect(menu.identity).toMatchObject({ name: "Ada", emoji: "😀", color: "royal" });
  expect(storage.setItem).not.toHaveBeenCalled();
});

it("restores an account and completes sign-out even when the storage getter throws", async () => {
  const account = { id: "guest", status: "guest", currentUsername: "Ada" };
  const onSignedOut = vi.fn();
  vi.stubGlobal("window", {
    get localStorage() { throw new DOMException("Blocked", "SecurityError"); },
    dispatchEvent: vi.fn(),
  });
  vi.stubGlobal("fetch", vi.fn()
    .mockResolvedValueOnce(Response.json({ account }))
    .mockResolvedValueOnce(Response.json({ ok: true })));

  const menu = bindAccount({ onSignedOut });
  await expect(menu.ensureGeneratedGuestAccount()).resolves.toEqual(account);
  await menu.actions.signOut();
  expect(onSignedOut).toHaveBeenCalledOnce();
  expect(window.dispatchEvent).toHaveBeenCalledOnce();
});

it("keeps a guest’s identity and match until switching accounts confirms logout", async () => {
  const data = new Map();
  const storage = {
    getItem: (key) => data.get(key) ?? null,
    setItem: (key, value) => data.set(key, value),
    removeItem: (key) => data.delete(key),
  };
  vi.stubGlobal("window", { localStorage: storage, dispatchEvent: vi.fn() });
  const account = { id: "guest", status: "guest", currentUsername: "Guest123" };
  const oldName = "settlehex:lobby:playerName";
  storage.setItem(oldName, account.currentUsername);
  writeLastActiveMatch(storage, { matchID: "table", playerID: "0" });

  // Bind the actual confirmation action without starting page effects.
  const switchAccounts = bindAccount({ initialAccount: account }).overlays.handleAccountSwitch;
  const fetch = vi.fn()
    .mockRejectedValueOnce(new TypeError("Lost reply"))
    .mockResolvedValueOnce(Response.json({ account }))
    .mockResolvedValueOnce(Response.json({ ok: true }));
  vi.stubGlobal("fetch", fetch);

  await switchAccounts();
  expect(fetch).toHaveBeenNthCalledWith(1, "/api/account/logout", expect.objectContaining({ method: "POST" }));
  expect(storage.getItem(oldName)).toBe(account.currentUsername);
  expect(readLastActiveMatch(storage)?.matchID).toBe("table");

  await switchAccounts();
  expect(storage.getItem(oldName)).toBeNull();
  expect(readLastActiveMatch(storage)).toBeNull();
});
