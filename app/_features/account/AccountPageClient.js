"use client";

import { useEffect, useState } from "react";
import { AccountPageView } from "./AccountPageView";
import { SiteAccountMenu } from "./SiteAccountMenu";
import { useSiteAccount } from "./useSiteAccount";

// The account page and its header share one account state, as the homepage
// does: signing in, editing the profile or signing out on the page updates the
// header's control at once, and the reverse.
export function AccountPageClient() {
  const account = useSiteAccount({ refreshOnChange: true });
  const accountId = account.account?.id ?? null;
  const accountStatus = account.account?.status ?? null;
  const [email, setEmail] = useState(null);

  // The sign-in email is only on /me; read it again whenever who is signed in
  // changes (sign-in, saving a guest profile, sign-out).
  useEffect(() => {
    if (!accountId || accountStatus !== "claimed") {
      setEmail(null);
      return undefined;
    }
    let cancelled = false;
    fetch("/api/account/me", { cache: "no-store" })
      .then((response) => (response.ok ? response.json() : null))
      .then((data) => {
        if (!cancelled) setEmail(data?.email ?? null);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [accountId, accountStatus]);

  return (
    <AccountPageView
      ready={account.accountReady}
      account={account.account}
      email={email}
      authOptions={account.authOptions}
      accountControl={<SiteAccountMenu account={account} />}
      onLogIn={account.actions.openSignIn}
      onEditProfile={account.actions.openIdentity}
      onSignOut={account.actions.signOut}
      onEmailSignIn={account.overlays.handleAuthEmailSignIn}
      onEmailSignUp={account.overlays.handleAuthEmailSignUp}
      onSignInProvider={account.actions.signInWithProvider}
      onUseExistingAccount={account.actions.openAccountSwitch}
    />
  );
}
