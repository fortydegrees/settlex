"use client";

import React from "react";
import { LazyDialog } from "../../ui/LazyDialog";
import { AlertDialog } from "../../ui/AlertDialog";
import { StatusBanner } from "../../ui/StatusBanner";
import { SystemAccountMenu } from "../home/SystemAccountMenu";
import { useMatchAlerts } from "../matches/alerts/useMatchAlerts.js";
import { useSiteAccount } from "./useSiteAccount";

let accountEntryModalPromise;
const loadAccountEntryModal = () =>
  (accountEntryModalPromise ??= import("./AccountEntryModal"));
const LazyAccountEntryModal = React.lazy(() =>
  loadAccountEntryModal().then((module) => ({ default: module.AccountEntryModal }))
);

let identityModalPromise;
const loadIdentityModal = () => (identityModalPromise ??= import("./IdentityModal"));
const LazyIdentityModal = React.lazy(() =>
  loadIdentityModal().then((module) => ({ default: module.IdentityModal }))
);

// Fetch the dialogs ahead of the first click (the homepage does this while idle).
export const preloadAccountDialogs = () => Promise.all([loadAccountEntryModal(), loadIdentityModal()]);

// The site header and /account share one login and profile setup flow.
// It owns the sign-in and profile dialogs, so
// any page with the control can sign people in. `account` is a useSiteAccount
// result. `showErrors` = false leaves error display to the page (the
// homepage's own banner already shows the same error).
export function SiteAccountMenu({ account, showErrors = true }) {
  const matchAlerts = useMatchAlerts();
  if (!account.accountReady && account.account?.status !== "claimed") return <AccountPlaceholder />;
  const handleMatchAlertAction = (action) => {
    if (action === "enable") return matchAlerts.enable();
    if (action === "disable") return matchAlerts.disable();
    if (action === "resume") return matchAlerts.resume();
    return Promise.resolve();
  };

  return (
    <>
      <SystemAccountMenu
        identity={account.identity}
        accountStatus={account.account?.status}
        passwordless={account.authOptions?.emailOtp}
        hasIdentity={account.hasIdentity}
        signingOut={account.signingOut}
        matchAlertDisplay={matchAlerts.display}
        matchAlertLoading={matchAlerts.loading}
        matchAlertError={matchAlerts.error}
        onMatchAlertAction={handleMatchAlertAction}
        onOpenAccount={account.actions.goToAccount}
        onOpenSignIn={account.actions.openSignIn}
        onOpenSaveProfile={account.actions.openSaveProfile}
        onSignOut={account.actions.signOut}
      />

      <LazyDialog
        component={LazyAccountEntryModal}
        open={account.entryModal.open}
        mode={account.entryModal.mode}
        ranked={account.entryModal.ranked}
        welcome={account.entryModal.welcome}
        emailLink={account.entryModal.emailLink}
        onConfirmLink={account.overlays.confirmLink}
        focusEmail={account.entryModal.focusEmail}
        onSendCode={account.overlays.sendCode}
        onVerifyCode={account.overlays.verifyCode}
        authOptions={account.authOptions}
        onClose={account.overlays.closeEntryModal}
        onEmailSignIn={account.overlays.handleAuthEmailSignIn}
        onEmailSignUp={account.overlays.handleAuthEmailSignUp}
        onSignInProvider={account.actions.signInWithProvider}
        onUseExistingAccount={account.actions.openAccountSwitch}
      />

      <LazyDialog
        component={LazyIdentityModal}
        open={account.showIdentity}
        setup={account.identityModal?.setup}
        ranked={account.identityModal?.ranked}
        onSubmit={account.overlays.handleIdentitySubmit}
        onUseAnotherEmail={account.identityModal?.emailSetup ? account.overlays.useAnotherEmail : undefined}
        onClose={account.overlays.closeIdentity}
        initialName={account.identity.name}
        initialEmoji={account.identity.emoji}
        initialColor={account.identity.color}
      />

      <AlertDialog
        open={Boolean(account.confirmAccountSwitch)}
        onOpenChange={(open) => { if (!open) account.overlays.closeAccountSwitch?.(); }}
        title="Switch accounts?"
        description="You’ll lose access to this guest profile unless you sign up first."
        confirmLabel="Switch accounts"
        cancelLabel="Stay here"
        confirmVariant="primary"
        onConfirm={account.overlays.handleAccountSwitch}
      />

      {showErrors ? (
        <StatusBanner
          show={Boolean(account.error)}
          overlay
          variant="danger"
          title={account.error}
          className="max-w-md"
          onDismiss={account.actions.dismissError}
        />
      ) : null}
    </>
  );
}

// Until the account is known, a quiet placeholder holds the control's place,
// so a signed-in visitor never sees Sign in flash first.
export function AccountPlaceholder() {
  return (
    <span
      aria-hidden="true"
      className="settlehex-ui-skeleton block h-11 w-11 rounded-pill sm:w-[9.5rem]"
    />
  );
}

// The account control for PageFrame pages: its own account state, restored
// on load, and a server refresh after sign-in or sign-out so the page shows
// what the new viewer should see. Pass it as PageFrame's `account`.
export function SiteAccountControl({ initialAccount }) {
  const account = useSiteAccount({ initialAccount, refreshOnChange: true });
  return <SiteAccountMenu account={account} />;
}
