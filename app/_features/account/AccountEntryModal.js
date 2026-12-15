"use client";

import React, { useState } from "react";
import {
  EnvelopeIcon,
  LockClosedIcon,
} from "@heroicons/react/24/outline";
import { Button } from "../../ui/Button";
import { ResizeRegion } from "../../ui/ResizeRegion";
import { Dialog } from "../../ui/Dialog";
import { Input } from "../../ui/Input";
import { PasswordlessForm, WelcomePlayer } from "./PasswordlessForm";
import { ProviderIcon } from "./ProviderIcon";
import { EmailAuthModeToggle } from "./EmailAuthModeToggle";
import { InlineFormError, describeFailure } from "./ProfileFields";

const MODE_COPY = Object.freeze({
  "auth-first": {
    title: "Sign in",
    authMode: "signIn",
  },
  "save-profile": {
    title: "Sign up",
    description: "Keep your games and choose a username.",
    authMode: "signUp",
  },
});

const PROVIDER_NAMES = Object.freeze({ discord: "Discord", google: "Google" });

// Sign in or create an account: the sign-in dialog and the /account page both
// use it. Providers come first (one tap); email follows. `authMode` picks the
// starting tab: saving a guest profile starts on Create account.
export function AccountAuthForm({
  authOptions,
  authMode: initialAuthMode = "signIn",
  onEmailSignIn,
  onEmailSignUp,
  onSignInProvider,
  onUseExistingAccount,
  signupOnly = false,
}) {
  const [authMode, setAuthMode] = useState(initialAuthMode);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState("");
  const socialProviders = authOptions.socialProviders.filter(
    (provider) => PROVIDER_NAMES[provider]
  );
  const hasEmail = Boolean(authOptions.emailPassword);

  const handleEmailSubmit = async (event) => {
    event.preventDefault();
    const normalizedEmail = email.trim();

    if (!normalizedEmail || !password) {
      setError("Enter your email and a password.");
      return;
    }

    setSubmitting("email");
    setError("");

    try {
      if (authMode === "signUp") {
        await onEmailSignUp({ email: normalizedEmail, password });
      } else {
        await onEmailSignIn({ email: normalizedEmail, password });
      }
      setPassword("");
    } catch (err) {
      setError(describeFailure(err, authMode === "signUp" ? "Your account wasn't created. Try again." : "You weren't signed in. Try again."));
    } finally {
      setSubmitting("");
    }
  };

  const handleProvider = async (provider) => {
    setSubmitting(provider);
    setError("");

    try {
      await onSignInProvider(provider);
    } catch (err) {
      setError(describeFailure(err, `${PROVIDER_NAMES[provider]} sign-in didn't start. Try again.`));
      setSubmitting("");
    }
  };

  return (
    <div className="grid gap-ui-4">
      {socialProviders.length > 0 ? (
        <div className="grid gap-ui-2">
          {socialProviders.map((provider) => (
            <Button
              key={provider}
              type="button"
              variant="secondary"
              size="md"
              className="w-full"
              disabled={Boolean(submitting)}
              pending={submitting === provider}
              pendingLabel={`Opening ${PROVIDER_NAMES[provider]}…`}
              onClick={() => handleProvider(provider)}
            >
              <ProviderIcon provider={provider} />
              Continue with {PROVIDER_NAMES[provider]}
            </Button>
          ))}
        </div>
      ) : null}

      {socialProviders.length > 0 && hasEmail ? (
        <div className="flex items-center gap-ui-3 type-caption text-ink-muted" aria-hidden="true">
          <span className="h-px flex-1 bg-edge-subtle" />
          or with email
          <span className="h-px flex-1 bg-edge-subtle" />
        </div>
      ) : null}

      {hasEmail ? (
        <form className="grid gap-ui-3" onSubmit={handleEmailSubmit} noValidate>
          {!signupOnly ? <EmailAuthModeToggle value={authMode} onChange={(next) => { setAuthMode(next); setError(""); }} disabled={Boolean(submitting)} /> : null}

          <label className="grid gap-ui-2 type-label text-ink-secondary">
            Email
            <span className="relative">
              <EnvelopeIcon
                className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-muted"
                aria-hidden="true"
              />
              <Input
                type="email"
                autoComplete="email"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                placeholder="you@example.com"
                className="pl-ui-10"
              />
            </span>
          </label>

          <label className="grid gap-ui-2 type-label text-ink-secondary">
            Password
            <span className="relative">
              <LockClosedIcon
                className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-muted"
                aria-hidden="true"
              />
              <Input
                type="password"
                autoComplete={authMode === "signUp" ? "new-password" : "current-password"}
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                placeholder="Password"
                className="pl-ui-10"
              />
            </span>
          </label>

          <Button
            type="submit"
            size="lg"
            className="w-full"
            disabled={Boolean(submitting)}
            pending={submitting === "email"}
            pendingLabel={authMode === "signUp" ? "Creating account…" : "Signing in…"}
          >
            {authMode === "signUp" ? "Sign up" : "Sign in"}
          </Button>
        </form>
      ) : null}

      <InlineFormError message={error} />

      {onUseExistingAccount ? (
        <Button variant="ghost" className="w-full" disabled={Boolean(submitting)} onClick={onUseExistingAccount}>
          Sign in to an existing account
        </Button>
      ) : null}
    </div>
  );
}

export function AccountEntryModal({
  open,
  ranked = false,
  onSendCode,
  onVerifyCode,
  focusEmail,
  welcome,
  emailLink,
  onConfirmLink,
  mode,
  authOptions = { emailPassword: true, socialProviders: [] },
  onClose,
  onEmailSignIn,
  onEmailSignUp,
  onSignInProvider,
  onUseExistingAccount,
}) {
  const copy = MODE_COPY[mode] ?? MODE_COPY["auth-first"];
  const signupOnly = mode === "save-profile";

  const handleOpenChange = (nextOpen) => {
    if (!nextOpen) onClose();
  };

  if (authOptions.emailOtp || welcome) {
    return (
      <Dialog open={open} onOpenChange={handleOpenChange} initialFocus={false}
        title={welcome ? (welcome.first ? "Welcome!" : "Welcome back!") : "Log in to SettleHex"}
        titleClassName={welcome ? undefined : "sr-only"}
        bodyClassName={welcome ? "" : "!mt-0"} maxWidthClassName="max-w-sm" showClose>
        <ResizeRegion>
          {welcome ? <WelcomePlayer player={welcome.player} onClose={onClose} /> : (
            <PasswordlessForm authOptions={authOptions} ranked={ranked} focusEmail={focusEmail}
              emailLink={emailLink} onConfirmLink={onConfirmLink}
              onSendCode={onSendCode} onVerifyCode={onVerifyCode} onSignInProvider={onSignInProvider} />
          )}
        </ResizeRegion>
      </Dialog>
    );
  }

  return (
    <Dialog
      open={open}
      onOpenChange={handleOpenChange}
      title={ranked ? "Play ranked 1v1" : copy.title}
      description={ranked ? "Sign in or sign up to play ranked." : copy.description}
      maxWidthClassName="max-w-md"
      showClose
    >
      <ResizeRegion>
        <AccountAuthForm
          key={mode}
          authMode={copy.authMode}
          authOptions={authOptions}
          onEmailSignIn={onEmailSignIn}
          onEmailSignUp={onEmailSignUp}
          onSignInProvider={onSignInProvider}
          signupOnly={signupOnly}
          onUseExistingAccount={signupOnly ? onUseExistingAccount : undefined}
        />
        {ranked && <Button variant="ghost" className="mt-ui-2 w-full" onClick={onClose}>Not now</Button>}
      </ResizeRegion>
    </Dialog>
  );
}
