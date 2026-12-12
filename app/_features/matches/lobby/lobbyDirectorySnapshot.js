import { lobbyListing } from "../../../../lib/shared/lobbyListing.js";

// One directory per browser tab. Only the account that supplied a snapshot can
// reuse its personal rows. The public sections also work across guest creation.
let latest = null;

export function rememberDirectory(lists, accountId) {
  latest = { lists, accountId: accountId ?? null };
}

export function hasDirectoryFor(accountId) {
  return latest?.accountId === (accountId ?? null);
}

export function directoryForReturn(accountId, departingRoom) {
  const seats = departingRoom?.seats?.filter((seat) => !seat.isYou) ?? [];
  const stillOpen = departingRoom?.status === "open" && departingRoom.visibility === "public" &&
    seats.length > 0 && seats.length < departingRoom.seatCount;
  if (!latest && !stillOpen) return null;
  const lists = latest?.lists ?? { mine: [], open: [], live: [] };
  const mine = hasDirectoryFor(accountId) ? lists.mine : [];
  const row = stillOpen ? lobbyListing(departingRoom, seats) : null;
  const oldIndex = lists.open.findIndex((item) => item.id === departingRoom?.id);
  const open = lists.open.filter((item) => item.id !== departingRoom?.id);
  if (row) open.splice(Math.max(0, oldIndex), 0, row);
  return { mine: mine.filter((item) => item.id !== departingRoom?.id), open, live: lists.live };
}

export async function fetchDirectory(signal) {
  const response = await fetch("/api/lobbies", { cache: "no-store", signal });
  const lists = await response.json().catch(() => null);
  if (!response.ok || !lists) throw Object.assign(new Error(lists?.error), { status: response.status });
  return { lists, accountId: response.headers.get("X-SettleHex-Account") };
}
