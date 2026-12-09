import { isLiveSeatOccupied } from "../../lib/shared/playerIdentity.js";
import { requireMatchID, requirePlayerID } from "../../lib/server/matches/matchRequest.js";

const unavailable = () => Object.assign(new Error("Couldn’t verify the duel."), { status: 503 });
const wrongSeat = () => Object.assign(new Error("Couldn’t verify your seat in this duel."), { status: 403 });

// Only the game server can authenticate a seat without mutating it. Return a
// status to the app; keep the credential-bearing metadata inside this process.
export async function getInterruptedDuelStatus(server, { matchID, playerID, accountId, credentials }) {
  requireMatchID(matchID);
  const seatID = requirePlayerID(playerID);
  if (!accountId || typeof credentials !== "string" || !credentials) throw wrongSeat();
  const record = await server.db.fetch(matchID, { metadata: true });
  if (!record || !Object.hasOwn(record, "metadata")) throw unavailable();
  const { metadata } = record;
  if (metadata == null) return "released";
  const players = Object.values(metadata.players ?? {});
  const seat = metadata.players?.[seatID];
  if (players.length !== 2 || String(seat?.id) !== seatID ||
      players.some(player => !player || player.id == null)) throw unavailable();
  if (["friend_challenge", "bot_game"].includes(metadata.setupData?.matchKind)) throw wrongSeat();

  const occupied = players.filter(isLiveSeatOccupied);
  if (occupied.some(player => player.data?.participantType !== "human" || !player.data?.accountId)) {
    throw unavailable();
  }
  const owned = occupied.filter(player => player.data.accountId === accountId);
  if (owned.length === 0) return "released";
  if (owned.length !== 1 || owned[0] !== seat || !seat.credentials ||
      !await server.auth.authenticateCredentials({ playerID: seatID, credentials, metadata })) {
    throw wrongSeat();
  }
  return occupied.length === 2 ? "filled" : "waiting";
}
