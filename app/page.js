import { Suspense } from "react";
import { OpeningHomeTable } from "./_features/home/OpeningHomeTable";
import { headers } from "next/headers";
import { listBotOpponents } from "../lib/server/matches/botMatch.js";
import { getSessionAccount } from "../lib/server/accounts/getSessionAccount.js";
import { HomeTableClient } from "./_features/home/HomeTableClient";
import { HOME_METADATA } from "./metadata";

export const metadata = HOME_METADATA;

async function getInitialHomeAccount() {
  try {
    const sessionAccount = await getSessionAccount({
      headers: await headers()
    });

    return sessionAccount?.account ?? null;
  } catch (err) {
    return null;
  }
}

async function HomeWithAccount() {
  const initialAccount = await getInitialHomeAccount();

  return (
    <HomeTableClient
      initialAccount={initialAccount}
      initialBotOpponents={listBotOpponents(initialAccount?.id)}
    />
  );
}

export default function Home() {
  return (
    <Suspense fallback={<OpeningHomeTable />}>
      <HomeWithAccount />
    </Suspense>
  );
}
