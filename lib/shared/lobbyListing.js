export const getLobbyUrl = (id) => `/lobby/${encodeURIComponent(id)}`;

// Only these fields are public, even when the source is a host's room view.
export function lobbyListing(room, seats = room.seats) {
  const host = seats.find((seat) => seat.isHost) ?? seats[0];
  return {
    id: room.id,
    visibility: room.visibility,
    lobbyUrl: getLobbyUrl(room.id),
    hostName: host?.name ?? null,
    players: seats.map(({ name, emoji, color }) => ({ name, emoji, color })),
    seatCount: room.seatCount,
    settings: room.settings,
    preset: room.preset,
    basePreset: room.basePreset,
    gameMatchID: room.gameMatchID ?? null,
  };
}
