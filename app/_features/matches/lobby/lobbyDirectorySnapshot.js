// One directory per browser tab. Only the account that supplied a snapshot can
// reuse its personal rows. The public sections also work across guest creation.
let latest = null;

export function rememberDirectory(lists, accountId) {
  latest = { lists, accountId: accountId ?? null };
}

export function hasDirectoryFor(accountId) {
  return latest?.accountId === (accountId ?? null);
}

export function directoryForReturn(accountId, leavingId) {
  if (!latest) return null;
  const { lists } = latest;
  const mine = hasDirectoryFor(accountId) ? lists.mine : [];
  return {
    mine: mine.filter((row) => row.id !== leavingId),
    open: lists.open.filter((row) => row.id !== leavingId),
    live: lists.live,
  };
}

export async function fetchDirectory(signal) {
  const response = await fetch("/api/lobbies", { cache: "no-store", signal });
  const lists = await response.json().catch(() => null);
  if (!response.ok || !lists) throw new Error(lists?.error || "Failed to load lobbies.");
  return { lists, accountId: response.headers.get("X-SettleHex-Account") };
}
