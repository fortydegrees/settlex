import { LobbyRoomClient } from "../../_features/matches/lobby/LobbyRoomClient";

export const metadata = { title: "Game lobby", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

export default async function LobbyPage({ params }) {
  const { lobbyID } = await params;
  return <LobbyRoomClient key={lobbyID} lobbyId={lobbyID} />;
}
