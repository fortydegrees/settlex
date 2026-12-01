export async function provisionFriendChallengeGuestIdentity({
  loadCurrentAccount,
  ensureAnonymousSession,
  upsertGuestIdentity,
}) {
  const current = await loadCurrentAccount();
  if (!current || !Object.hasOwn(current, "account")) throw new Error("Unable to check your account.");
  if (current.account) return current;
  await ensureAnonymousSession();
  return upsertGuestIdentity();
}
