import React, { useState } from "react";
import { expect, fn, userEvent, waitFor, within } from "@storybook/test";
import { SiteHeader } from "../../ui/PageFrame";
import { MatchAlertContext } from "../matches/alerts/MatchAlertProvider.js";
import {
  guestIdentity,
  matchAlertFixtures,
  savedIdentity,
} from "../dev/storybook/accountFixtures";
import { AccountPlaceholder, SiteAccountMenu } from "./SiteAccountMenu";

// The site header's wired account control in each account state. The real
// control gets its state from useSiteAccount; here a small harness stands in
// for it, so the menu and its sign-in and profile dialogs behave as on the site
// (Sign in opens the entry dialog, Sign up opens the guest claim form).

const EMPTY_IDENTITY = Object.freeze({ name: "", emoji: "😀", color: "royal" });
const CLOSED = Object.freeze({ open: false, mode: "auth-first" });
const AUTH_OPTIONS = Object.freeze({ emailPassword: true, socialProviders: ["google", "discord"] });

const matchAlerts = {
  display: matchAlertFixtures.off,
  loading: false,
  error: "",
  enable: fn(() => Promise.resolve()),
  disable: fn(() => Promise.resolve()),
  resume: fn(() => Promise.resolve()),
  requestAnnouncement: fn(),
};

const callbacks = {
  goToAccount: fn(),
  signInWithProvider: fn(),
  continueAsGuest: fn(),
  signOut: fn(),
  handleIdentitySubmit: fn(),
  handleAuthEmailSignIn: fn(),
  handleAuthEmailSignUp: fn(),
};

function useStoryAccount({ status, identity, error = "" }) {
  const [entryModal, setEntryModal] = useState(CLOSED);
  const [showIdentity, setShowIdentity] = useState(false);
  const [confirmAccountSwitch, setConfirmAccountSwitch] = useState(false);
  const [currentError, setCurrentError] = useState(error);
  const hasIdentity = status !== "signed-out";
  return {
    account: hasIdentity ? { status, currentUsername: identity.name } : null,
    accountReady: true,
    hasIdentity,
    identity,
    error: currentError,
    entryModal,
    showIdentity,
    confirmAccountSwitch,
    authOptions: AUTH_OPTIONS,
    actions: {
      openIdentity: () => setShowIdentity(true),
      openSignIn: () => setEntryModal({ open: true, mode: "auth-first" }),
      openSaveProfile: () => setEntryModal({ open: true, mode: "save-profile" }),
      goToAccount: callbacks.goToAccount,
      signInWithProvider: callbacks.signInWithProvider,
      continueAsGuest: callbacks.continueAsGuest,
      signOut: callbacks.signOut,
      openAccountSwitch: () => setConfirmAccountSwitch(true),
      dismissError: () => setCurrentError(""),
    },
    overlays: {
      handleIdentitySubmit: callbacks.handleIdentitySubmit,
      handleAuthEmailSignIn: callbacks.handleAuthEmailSignIn,
      handleAuthEmailSignUp: callbacks.handleAuthEmailSignUp,
      closeAccountSwitch: () => setConfirmAccountSwitch(false),
      handleAccountSwitch: () => setEntryModal({ open: true, mode: "auth-first" }),
      closeIdentity: () => setShowIdentity(false),
      closeEntryModal: () => setEntryModal(CLOSED),
    },
  };
}

function StoryAccountControl({ status, identity, error }) {
  const account = useStoryAccount({ status, identity, error });
  return <SiteAccountMenu account={account} />;
}

function SiteHeaderHarness({ status, identity, error, currentPath }) {
  const account =
    status === "loading" ? (
      <AccountPlaceholder />
    ) : (
      <StoryAccountControl status={status} identity={identity} error={error} />
    );
  return (
    <MatchAlertContext.Provider value={matchAlerts}>
      <SiteHeader currentPath={currentPath} account={account} />
    </MatchAlertContext.Provider>
  );
}

const meta = {
  title: "Product Patterns/Account & Identity/Site Account Control",
  component: SiteHeaderHarness,
  parameters: { layout: "fullscreen" },
  args: {
    status: "signed-out",
    identity: EMPTY_IDENTITY,
    error: "",
    currentPath: "/lobbies",
  },
  argTypes: {
    status: { control: false },
    identity: { control: false },
    currentPath: { control: "select", options: ["/", "/lobbies"] },
  },
};

export default meta;

export const SignedOut = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await userEvent.click(canvas.getByRole("button", { name: /sign in/i }));
    const body = within(canvasElement.ownerDocument.body);
    await waitFor(() => expect(body.getByRole("dialog")).toBeVisible());
  },
};

export const Guest = {
  args: { status: "guest", identity: guestIdentity },
};

export const SignedIn = {
  args: { status: "claimed", identity: savedIdentity },
};

// Before the account is known, a placeholder holds the control's place so a
// signed-in visitor never sees Sign in flash first.
export const Loading = {
  args: { status: "loading" },
};

export const AccountError = {
  args: {
    status: "claimed",
    identity: savedIdentity,
    error: "Couldn't sign out. Check your connection and try again.",
  },
};

export const SignedOutPhone = {
  parameters: { viewport: { defaultViewport: "settlehexMobile" } },
};

export const SignedInPhone = {
  args: SignedIn.args,
  parameters: { viewport: { defaultViewport: "settlehexMobile" } },
};
