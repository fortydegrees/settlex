"use client";

import React, { useState } from "react";
import { Button } from "../../ui/Button";
import { PageFrame, PageHeader, PageSection } from "../../ui/PageFrame";
import { Skeleton } from "../../ui/PageState";
import { ProfileAvatar, ProfileLinkButton } from "../profile/ProfileParts.jsx";
import { AccountAuthForm } from "./AccountEntryModal";

// The /account page: who you are signed in as, how other players see you, and
// how you sign in. Signed out it is a sign-in page; a guest is offered to save
// the profile. The page and its header share one account state
// (AccountPageClient), so signing in here updates the header too.

function ProfileRow({ account, actions }) {
  return (
    <div className="flex flex-wrap items-center gap-x-ui-4 gap-y-ui-3">
      <ProfileAvatar emoji={account.avatarEmoji} color={account.avatarColor} size="header" />
      <div className="min-w-0 flex-1">
        <p className="break-words type-section text-ink-primary">{account.currentUsername}</p>
        {account.status === "guest" && <p className="type-body-small text-ink-secondary">Guest profile</p>}
      </div>
      <div className="flex flex-wrap items-center gap-ui-2">{actions}</div>
    </div>
  );
}

function SignOutButton({ onSignOut, children = "Sign out" }) {
  const [pending, setPending] = useState(false);
  return (
    <Button
      type="button"
      variant="secondary"
      size="sm"
      pending={pending}
      pendingLabel="Signing out…"
      onClick={async () => {
        setPending(true);
        try {
          await onSignOut();
        } finally {
          setPending(false);
        }
      }}
    >
      {children}
    </Button>
  );
}

function LoadingAccount() {
  return (
    <>
      <PageHeader title="Account" />
      <PageSection>
        <div className="flex items-center gap-ui-4" aria-hidden="true">
          <Skeleton className="h-12 w-12 sm:h-14 sm:w-14" />
          <div className="grid flex-1 gap-ui-2">
            <Skeleton className="h-4 w-40" />
            <Skeleton className="h-3 w-56" />
          </div>
        </div>
      </PageSection>
    </>
  );
}

function SignedOutAccount({ authOptions, onEmailSignIn, onEmailSignUp, onSignInProvider }) {
  return (
    <>
      <PageHeader title="Account" />
      <PageSection title="Log in or create an account">
        <div className="max-w-md">
          <AccountAuthForm
            authOptions={authOptions}
            authMode="signIn"
            onEmailSignIn={onEmailSignIn}
            onEmailSignUp={onEmailSignUp}
            onSignInProvider={onSignInProvider}
          />
        </div>
      </PageSection>
    </>
  );
}

function GuestAccount({ account, authOptions, onSignOut, onEmailSignUp, onSignInProvider, onUseExistingAccount }) {
  return (
    <>
      <PageHeader eyebrow="Account" title={account.currentUsername} />
      <PageSection title="Profile">
        <ProfileRow account={account} />
      </PageSection>
      <PageSection
        title="Sign up"
        description="Keep your games and choose a username."
      >
        <div className="max-w-md">
          <AccountAuthForm
            authOptions={authOptions}
            authMode="signUp"
            signupOnly
            onUseExistingAccount={onUseExistingAccount}
            onEmailSignUp={onEmailSignUp}
            onSignInProvider={onSignInProvider}
          />
        </div>
      </PageSection>
      <PageSection
        title="Leave this guest profile"
        description="Signing out removes this guest profile from your browser."
        actions={<SignOutButton onSignOut={onSignOut} />}
      />
    </>
  );
}

function ClaimedAccount({ account, email, onEditProfile, onSignOut }) {
  return (
    <>
      <PageHeader eyebrow="Account" title={account.currentUsername} />
      <PageSection title="Profile">
        <ProfileRow
          account={account}
          actions={
            <>
              <ProfileLinkButton href={`/u/${encodeURIComponent(account.currentUsername)}`}>
                Public profile
              </ProfileLinkButton>
              <Button type="button" variant="secondary" size="sm" onClick={onEditProfile}>
                Edit profile
              </Button>
            </>
          }
        />
      </PageSection>
      <PageSection title="Login method" actions={<SignOutButton onSignOut={onSignOut} />}>
        <dl className="grid gap-ui-1">
          <dt className="type-label text-ink-secondary">Email</dt>
          <dd className="break-all type-body text-ink-primary">{email || "Not set"}</dd>
        </dl>
      </PageSection>
    </>
  );
}

export function AccountPageView({
  ready = true,
  account = null,
  email = null,
  authOptions = { emailPassword: true, socialProviders: [] },
  accountControl = null,
  onEditProfile,
  onSignOut,
  onEmailSignIn,
  onEmailSignUp,
  onSignInProvider,
  onUseExistingAccount,
  onLogIn,
}) {
  const auth = { authOptions, onEmailSignIn, onEmailSignUp, onSignInProvider };
  let content;
  if (!ready) content = <LoadingAccount />;
  else if (authOptions.emailOtp && account?.status !== "claimed") {
    content = (
      <>
        <PageHeader title="Account" />
        <PageSection title={account ? "Profile" : "Log in to SettleHex"}
          actions={<Button onClick={onLogIn}>Log in</Button>}>
          {account && <ProfileRow account={account} />}
        </PageSection>
        {account && <PageSection title="Leave this guest profile"
          description="Signing out removes this guest profile from your browser."
          actions={<SignOutButton onSignOut={onSignOut} />} />}
      </>
    );
  } else if (!account) content = <SignedOutAccount {...auth} />;
  else if (account.status === "claimed") {
    content = <ClaimedAccount account={account} email={email} onEditProfile={onEditProfile} onSignOut={onSignOut} />;
  } else {
    content = <GuestAccount account={account} {...auth} onSignOut={onSignOut} onUseExistingAccount={onUseExistingAccount} />;
  }

  return (
    <PageFrame width="narrow" currentPath="/account" account={accountControl}>
      {content}
    </PageFrame>
  );
}
