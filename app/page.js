import { createElement } from "react";
import { listBotOpponents } from "../lib/server/matches/botMatch.js";
import { getPageAccount } from "../lib/server/accounts/getPageAccount.js";
import { HomeTableClient } from "./_features/home/HomeTableClient";
import { HOME_METADATA } from "./metadata";

export const metadata = HOME_METADATA;

export default async function Home() {
  const account = await getPageAccount();
  return createElement(HomeTableClient, { initialAccount: account, initialBotOpponents: listBotOpponents(account?.id) });
}
