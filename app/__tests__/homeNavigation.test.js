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

it("still opens the public homepage if the session cannot be read", async () => {
  getSessionAccount.mockRejectedValue(new Error("Session unavailable"));
  listBotOpponents.mockReturnValue([]);
  expect(renderToStaticMarkup(await Home())).toContain("Signed out");
  expect(listBotOpponents).toHaveBeenLastCalledWith(undefined);
});
