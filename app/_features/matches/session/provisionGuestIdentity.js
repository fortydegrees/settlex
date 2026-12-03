// Joining a seat needs an account: keep the signed-in one, otherwise start an
// anonymous session first and only then write the guest profile.
export async function provisionGuestIdentity({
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
