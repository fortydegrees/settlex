import { headers } from "next/headers";
import { getSessionAccount } from "../../../lib/server/accounts/getSessionAccount";
import { getDefaultLobbyService } from "../../api/lobbies/handler";
import { requireLobbyId } from "../../api/lobbies/[lobbyID]/handler";
import { LobbyRoomClient } from "../../_features/matches/lobby/LobbyRoomClient";

export const metadata = { title: "Game lobby", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

export default async function LobbyPage({ params }) {
  const { lobbyID } = await params;
  let initialAccount = null;
  let initialLobby = null;
  try {
    requireLobbyId(lobbyID);
    initialAccount = (await getSessionAccount({ headers: await headers() }))?.account ?? null;
    initialLobby = await getDefaultLobbyService().preview({ lobbyId: lobbyID, account: initialAccount, now: new Date() });
  } catch {
    // The client read handles missing rooms, retry and recovery.
  }
  return <LobbyRoomClient key={lobbyID} lobbyId={lobbyID} initialAccount={initialAccount} initialLobby={initialLobby} />;
}
