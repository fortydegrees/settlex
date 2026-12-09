import { getPageAccount } from "../../lib/server/accounts/getPageAccount.js";
import { getDefaultLobbyService } from "../api/lobbies/handler.js";
import { LobbyBrowserClient } from "../_features/matches/lobby/LobbyBrowserClient";

export const metadata = { title: "Lobbies", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

async function getInitialLists() {
  try {
    return await getDefaultLobbyService().listPublic({ now: new Date() });
  } catch {
    // The directory retries in the browser, where it also offers a manual retry.
    return null;
  }
}

export default async function LobbiesPage() {
  const [account, lists] = await Promise.all([
    getPageAccount(),
    getInitialLists(),
  ]);
  return <LobbyBrowserClient initialAccount={account} initialLists={lists} />;
}
