import { createElement, Fragment } from "react";
import { listBotOpponents } from "../lib/server/matches/botMatch.js";
import { getPageAccount } from "../lib/server/accounts/getPageAccount.js";
import { HomeTableClient } from "./_features/home/HomeTableClient";
import { HOME_METADATA, WEBSITE_SCHEMA } from "./metadata";

export const metadata = HOME_METADATA;

export default async function Home() {
  const account = await getPageAccount();
  return createElement(
    Fragment,
    null,
    createElement("script", {
      type: "application/ld+json",
      dangerouslySetInnerHTML: { __html: JSON.stringify(WEBSITE_SCHEMA).replace(/</g, "\\u003c") },
    }),
    createElement(HomeTableClient, {
      initialAccount: account,
      initialBotOpponents: listBotOpponents(account?.id),
    })
  );
}
