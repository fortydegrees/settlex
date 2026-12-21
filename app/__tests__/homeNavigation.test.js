import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it, vi } from "vitest";
import { getSessionAccount } from "../../lib/server/accounts/getSessionAccount";
import { listBotOpponents } from "../../lib/server/matches/botMatch";
import Home from "../page";

vi.mock("next/headers", () => ({ headers: async () => new Headers() }));
vi.mock("../../lib/server/accounts/getSessionAccount", () => ({ getSessionAccount: vi.fn() }));
vi.mock("../../lib/server/matches/botMatch", () => ({ listBotOpponents: vi.fn() }));
vi.mock("../_features/home/HomeTableClient", () => ({
  HomeTableClient: ({ initialAccount, initialBotOpponents }) => createElement("main", null,
    initialAccount?.currentUsername ?? "Signed out", initialBotOpponents.map(({ displayName }) => displayName).join(", ")),
}));

it("delivers the viewer and available modes together on the first homepage render", async () => {
  getSessionAccount.mockResolvedValue({ account: { id: "host", currentUsername: "HarbourFox" } });
  listBotOpponents.mockReturnValue([{ displayName: "SettleGraph" }]);
  const html = renderToStaticMarkup(await Home());
  expect(html).toContain("HarbourFox");
  expect(html).toContain("SettleGraph");
  expect(listBotOpponents).toHaveBeenCalledWith("host");
});

it("publishes the canonical site name in the signed-out homepage HTML", async () => {
  getSessionAccount.mockResolvedValue(null);
  listBotOpponents.mockReturnValue([]);
  const html = renderToStaticMarkup(await Home());
  const jsonLd = html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/);
  expect(jsonLd).not.toBeNull();
  expect(JSON.parse(jsonLd[1])).toEqual({
    "@context": "https://schema.org",
    "@type": "WebSite",
    name: "SettleHex",
    url: "https://settlehex.com/",
  });
});

it("still opens the public homepage if the session cannot be read", async () => {
  getSessionAccount.mockRejectedValue(new Error("Session unavailable"));
  listBotOpponents.mockReturnValue([]);
  expect(renderToStaticMarkup(await Home())).toContain("Signed out");
  expect(listBotOpponents).toHaveBeenLastCalledWith(undefined);
});
