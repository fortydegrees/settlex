import { LobbyBrowserClient } from "../_features/matches/lobby/LobbyBrowserClient";

export const metadata = { title: "Lobbies", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

export default function LobbiesPage() {
  return <LobbyBrowserClient />;
}
