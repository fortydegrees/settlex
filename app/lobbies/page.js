import { getPageAccount } from "../../lib/server/accounts/getPageAccount.js";
import { getDefaultLobbyService, readLobbyDirectory } from "../api/lobbies/handler.js";
import { LobbyBrowserClient } from "../_features/matches/lobby/LobbyBrowserClient";
import { LOBBIES_METADATA } from "../metadata";

export const metadata = LOBBIES_METADATA;
export const dynamic = "force-dynamic";

async function getInitialLists(account) {
  try {
    return await readLobbyDirectory(getDefaultLobbyService(), account, new Date());
  } catch {
    // The directory retries in the browser, where it also offers a manual retry.
    return null;
  }
}

export default async function LobbiesPage() {
  const account = await getPageAccount();
  const lists = await getInitialLists(account);
  return <LobbyBrowserClient initialAccount={account} initialLists={lists} />;
}
