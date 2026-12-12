import { authClient } from "../../../lib/client/authClient";
import { provisionGuestIdentity } from "../matches/session/provisionGuestIdentity";
import { notifyAccountChanged } from "./accountEvents";

export const appRequest = async ({ route, init }) => {
  const response = await fetch(route, init);
  const details = await response.json().catch(() => null);
  if (response.ok) return details;
  throw Object.assign(
    new Error(details?.error || details?.message || `HTTP ${response.status} ${response.statusText}`),
    { status: response.status, code: details?.code }
  );
};

export const loadCurrentAccount = () =>
  appRequest({ route: "/api/account/me", init: { cache: "no-store" } });

export async function logoutCurrentAccount() {
  try {
    await appRequest({ route: "/api/account/logout", init: { method: "POST" } });
  } catch (err) {
    // The logout may have committed before the connection failed.
    const session = await loadCurrentAccount().catch(() => null);
    if (session?.account !== null || session?.email !== null) throw err;
  }
}

export const provisionCurrentProfile = () =>
  appRequest({ route: "/api/account/guest", init: { method: "POST" } });

let provisioning;
export function ensurePlayAccount() {
  provisioning ??= provisionGuestIdentity({
    loadCurrentAccount,
    ensureAnonymousSession: async () => {
      const current = await authClient.getSession();
      if (current?.data?.user?.id) return current.data;
      if (current?.error) throw new Error(current.error.message || "Couldn't check your session.");
      const created = await authClient.signIn.anonymous();
      if (created?.error || !created?.data?.user?.id) {
        throw new Error(created?.error?.message || "Couldn't start a guest session.");
      }
      return created.data;
    },
    upsertGuestIdentity: async () => {
      const identity = await provisionCurrentProfile();
      if (identity?.account?.id) notifyAccountChanged();
      else throw new Error("Couldn't create your profile. Try again.");
      return identity;
    },
  }).finally(() => { provisioning = null; });
  return provisioning;
}
