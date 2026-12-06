"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { authClient } from "../../../lib/client/authClient";
import { appRequest, ensurePlayAccount, loadCurrentAccount, provisionCurrentProfile } from "./accountSession";
export { appRequest };
import { useMatchAlerts } from "../matches/alerts/useMatchAlerts.js";
import { clearLastActiveMatch } from "../matches/session/activeMatchStorage";
import { normalizePlayerColorId } from "../theme/playerColors";
import { notifyAccountChanged, subscribeAccountChanged } from "./accountEvents";
import {
  writeStoredPlayerIdentity
} from "./playerIdentityStorage";

// The account behind the site header and the homepage: who you are (guest,
// claimed account or nobody yet), restoring it on load, and the sign-in,
// sign-up, guest and profile dialogs' handlers. The homepage's play actions
// build on the same instance (useLobbyHomeActions), so its buttons and its
// header always agree; other site pages get their own through
// SiteAccountControl.

const DEFAULT_AUTH_OPTIONS = Object.freeze({
  emailPassword: true,
  socialProviders: []
});
const CLOSED_ENTRY_MODAL = Object.freeze({
  open: false,
  mode: "auth-first",
});

const getAccountIdentity = (account) => ({
  name: account?.currentUsername ?? "",
  emoji: account?.avatarEmoji ?? "",
  color: normalizePlayerColorId(account?.avatarColor ?? "")
});

export async function runAccountSignOutLifecycle({
  detachCurrentBrowser,
  logout,
  completeMatchAlertSignOut,
  refreshMatchAlerts,
  reportDetachWarning = (message, error) => console.warn(message, error),
} = {}) {
  const detachResult = await detachCurrentBrowser({ refreshAfterDetach: false });
  if (!detachResult?.safeToSignOut) {
    throw (
      detachResult?.error ??
      new Error("Failed to detach this browser from your account.")
    );
  }

  if (detachResult.reason === "local_unsubscribe_failed") {
    const message =
      detachResult.error?.message ??
      "The account was detached, but the browser kept its local subscription.";
    reportDetachWarning(message, detachResult.error);
  }

  await logout();
  completeMatchAlertSignOut?.(detachResult);
  await refreshMatchAlerts?.();
}

export async function runAccountEstablishedLifecycle({
  account,
  applyAccountIdentity,
  refreshMatchAlerts,
} = {}) {
  if (!account) return null;
  applyAccountIdentity?.(account);
  await refreshMatchAlerts?.();
  return account;
}

// `onSignedOut` runs after a successful sign-out (the homepage resets its
// matchmaking search there). `refreshOnChange` re-renders server components
// after this control changes the account, for pages whose server-rendered
// content depends on who is viewing.
export function useSiteAccount({
  initialAccount = null,
  onSignedOut = null,
  refreshOnChange = false
} = {}) {
  const router = useRouter();
  const {
    detachCurrentBrowser,
    completeMatchAlertSignOut,
    refresh: refreshMatchAlerts,
  } = useMatchAlerts();
  const [currentAccount, setCurrentAccount] = useState(initialAccount);
  const [error, setError] = useState("");
  const [showIdentity, setShowIdentity] = useState(false);
  const [confirmAccountSwitch, setConfirmAccountSwitch] = useState(false);
  const [entryModal, setEntryModal] = useState(CLOSED_ENTRY_MODAL);
  const [authOptions, setAuthOptions] = useState(DEFAULT_AUTH_OPTIONS);
  const [accountReady, setAccountReady] = useState(false);

  const onSignedOutRef = useRef(onSignedOut);
  onSignedOutRef.current = onSignedOut;
  const selfRef = useRef({});
  const switchingAccount = useRef(false);

  const hasIdentity = Boolean(currentAccount?.currentUsername?.trim());

  const announceChange = useCallback(() => {
    notifyAccountChanged(selfRef.current);
    if (refreshOnChange) router.refresh();
  }, [refreshOnChange, router]);

  const applyAccountIdentity = useCallback((account) => {
    if (!account) {
      setCurrentAccount(null);
      return;
    }

    const {
      name: nextName,
      emoji: nextEmoji,
      color: nextColor
    } = getAccountIdentity(account);

    setCurrentAccount(account);

    writeStoredPlayerIdentity(window.localStorage, {
      name: nextName,
      emoji: nextEmoji,
      color: nextColor
    });
  }, []);

  const clearLocalAccount = useCallback(() => {
    writeStoredPlayerIdentity(window.localStorage, {});
    clearLastActiveMatch(window.localStorage);
    setCurrentAccount(null);
    setShowIdentity(false);
    setEntryModal(CLOSED_ENTRY_MODAL);
  }, []);

  const restoreAccount = useCallback(async () => {
    const current = await loadCurrentAccount();
    // A new email or OAuth login might not have played before.
    const account = current?.account ?? (current?.email ? (await provisionCurrentProfile())?.account : null);
    return runAccountEstablishedLifecycle({
      account,
      applyAccountIdentity,
      refreshMatchAlerts,
    });
  }, [applyAccountIdentity, refreshMatchAlerts]);

  useEffect(() => {
    let cancelled = false;

    const loadAuthOptions = async () => {
      try {
        const options = await appRequest({ route: "/api/auth/options" });
        if (cancelled) return;

        setAuthOptions({
          emailPassword: options?.emailPassword !== false,
          socialProviders: Array.isArray(options?.socialProviders)
            ? options.socialProviders
            : []
        });
      } catch (err) {
        if (!cancelled) {
          setAuthOptions(DEFAULT_AUTH_OPTIONS);
        }
      }
    };

    void loadAuthOptions();

    return () => {
      cancelled = true;
    };
  }, []);

  // Another part of the page changed the account (a lobby made you a guest):
  // reload it rather than guess. A failed reload keeps what we have.
  useEffect(
    () =>
      subscribeAccountChanged(() => {
        void appRequest({ route: "/api/account/me" })
          .then((current) => {
            if (current?.account) applyAccountIdentity(current.account);
            else clearLocalAccount();
          })
          .catch(() => {});
      }, selfRef.current),
    [applyAccountIdentity, clearLocalAccount]
  );

  const closeEntryModal = useCallback(() => {
    setEntryModal((current) => ({ ...current, open: false }));
  }, []);

  const openSignIn = useCallback(() => {
    setEntryModal({ open: true, mode: "auth-first" });
  }, []);

  const openSaveProfile = useCallback(() => {
    setEntryModal({ open: true, mode: "save-profile" });
  }, []);

  const handleIdentitySubmit = useCallback(async ({ name, emoji, color }) => {
    const result = await appRequest({
      route: "/api/account/guest",
      init: {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username: name, avatarEmoji: emoji, avatarColor: normalizePlayerColorId(color) }),
      },
    });
    applyAccountIdentity(result.account);
    announceChange();
    setShowIdentity(false);
    setError("");
  }, [announceChange, applyAccountIdentity]);

  const closeIdentity = useCallback(() => {
    setShowIdentity(false);
  }, []);

  const handleAuthEmailSignIn = useCallback(
    async ({ email, password }) => {
      const result = await authClient.signIn.email({
        email,
        password,
      });

      if (result?.error) {
        throw new Error(result.error.message || "Unable to sign in.");
      }

      await restoreAccount();
      announceChange();
      setError("");
      closeEntryModal();
    },
    [announceChange, closeEntryModal, restoreAccount]
  );

  const handleAuthEmailSignUp = useCallback(
    async ({ email, password }) => {
      const result = await authClient.signUp.email({
        email,
        password,
        name:
          currentAccount?.currentUsername ||
          email.split("@")[0] ||
          "Settlehex player",
      });

      if (result?.error) {
        throw new Error(result.error.message || "Unable to create account.");
      }

      await restoreAccount();
      announceChange();
      setError("");
      closeEntryModal();
    },
    [announceChange, currentAccount, closeEntryModal, restoreAccount]
  );

  useEffect(() => {
    let cancelled = false;

    const restoreInitialAccount = async () => {
      if (initialAccount?.id) {
        await runAccountEstablishedLifecycle({
          account: initialAccount,
          applyAccountIdentity,
          refreshMatchAlerts,
        });
        if (!cancelled) setAccountReady(true);
        return;
      }

      try {
        await restoreAccount();
      } catch {
        // A failed read should never create a replacement guest.
      }
      if (!cancelled) setAccountReady(true);
    };

    void restoreInitialAccount();

    return () => {
      cancelled = true;
    };
  }, [
    applyAccountIdentity,
    initialAccount,
    refreshMatchAlerts,
    restoreAccount,
  ]);

  const ensureGeneratedGuestAccount = useCallback(async () => {
    const { account } = await ensurePlayAccount();
    return runAccountEstablishedLifecycle({ account, applyAccountIdentity, refreshMatchAlerts });
  }, [applyAccountIdentity, refreshMatchAlerts]);

  const openIdentity = useCallback(() => {
    if (currentAccount?.status === "claimed") setShowIdentity(true);
  }, [currentAccount?.status]);

  const signOut = useCallback(async () => {
    setError("");

    try {
      await runAccountSignOutLifecycle({
        detachCurrentBrowser,
        logout: () =>
          appRequest({
            route: "/api/account/logout",
            init: { method: "POST" }
          }),
        completeMatchAlertSignOut,
        refreshMatchAlerts,
      });
    } catch (err) {
      setError(err?.message || "Failed to sign out.");
      throw err;
    }

    clearLocalAccount();
    onSignedOutRef.current?.();
    announceChange();
  }, [
    announceChange,
    clearLocalAccount,
    completeMatchAlertSignOut,
    detachCurrentBrowser,
    refreshMatchAlerts,
  ]);

  useEffect(() => {
    const url = new URL(window.location.href);
    if (!url.searchParams.has("accountProviderError")) return;
    const code = url.searchParams.get("error");
    setError(code === "GUEST_PROFILE_CONFLICT"
      ? "This sign-in already belongs to another SettleHex profile. Use a different sign-in to keep your guest games."
      : "Sign-in didn’t complete. Try again.");
    for (const key of ["accountProviderError", "error", "error_description"]) url.searchParams.delete(key);
    window.history.replaceState(window.history.state, "", url);
  }, []);

  const signInWithProvider = useCallback(
    async (provider) => {
      setError("");

      const errorUrl = new URL(window.location.href);
      errorUrl.searchParams.set("accountProviderError", "1");
      const result = await authClient.signIn.social({
        provider,
        callbackURL: window.location.href,
        errorCallbackURL: errorUrl.toString(),
        disableRedirect: true
      });

      if (result?.error) {
        setError(result.error.message || "Failed to start sign in.");
        throw new Error(result.error.message || "Failed to start sign in.");
      }

      const redirectUrl = result?.data?.url;
      if (!redirectUrl) throw new Error("The sign-in provider did not return a sign-in page.");
      window.location.assign(redirectUrl);
    },
    []
  );

  const continueAsGuest = useCallback(async () => {
    await ensureGeneratedGuestAccount();
    setError("");
    closeEntryModal();
  }, [closeEntryModal, ensureGeneratedGuestAccount]);

  return {
    account: currentAccount,
    accountReady,
    error,
    setError,
    hasIdentity,
    identity: getAccountIdentity(currentAccount),
    showIdentity,
    confirmAccountSwitch,
    entryModal,
    authOptions,
    ensureGeneratedGuestAccount,
    actions: {
      openIdentity,
      openSignIn,
      openSaveProfile,
      signInWithProvider,
      goToAccount: () => router.push("/account"),
      continueAsGuest,
      signOut: () => signOut().catch(() => {}),
      openAccountSwitch: () => setConfirmAccountSwitch(true),
      dismissError: () => setError("")
    },
    overlays: {
      closeAccountSwitch: () => setConfirmAccountSwitch(false),
      handleAccountSwitch: async () => {
        if (switchingAccount.current) return;
        switchingAccount.current = true;
        try {
          await signOut();
          openSignIn();
        } catch {
          // signOut displays the failure and leaves the guest session available.
        } finally {
          switchingAccount.current = false;
        }
      },
      handleIdentitySubmit,
      handleAuthEmailSignIn,
      handleAuthEmailSignUp,
      closeIdentity,
      closeEntryModal
    }
  };
}
