"use client";

import React, { useEffect, useRef, useState } from "react";
import {
  EnvelopeIcon,
  LockClosedIcon,
} from "@heroicons/react/24/outline";
import { Button } from "../../ui/Button";
import { ResizeRegion } from "../../ui/ResizeRegion";
import { Dialog } from "../../ui/Dialog";
import { Input } from "../../ui/Input";
import { EmailAuthModeToggle } from "./EmailAuthModeToggle";
import { Popover } from "../../ui/Popover";
import { normalizePlayerColorId } from "../theme/playerColors";
import { ProfileAvatar } from "../profile/ProfileParts.jsx";
import {
  InlineFormError,
  ProfileAppearance,
  UsernameField,
  describeFailure,
  getUsernameProblem,
} from "./ProfileFields";
import { buildSuggestedGuestIdentity } from "./playerIdentityStorage";
import styles from "./AccountEntryModal.module.css";

const MODE_COPY = Object.freeze({
  "auth-first": {
    title: "Sign in",
    description: "Sign in to keep your name and games on any device.",
    authMode: "signIn",
  },
  "save-profile": {
    title: "Save this profile",
    description: "Create an account to keep your name and games on any device.",
    authMode: "signUp",
  },
});

function getPlayCopy(intent, name) {
  if (intent === "friend") {
    return {
      title: "Choose a username to create an invite",
      cta: name ? `Create invite as ${name}` : "Use username and create invite",
    };
  }

  return {
    title: "Choose a username to play online",
    cta: name ? `Play online as ${name}` : "Use username and play",
  };
}

const PROVIDER_NAMES = Object.freeze({ discord: "Discord", google: "Google" });

function ProviderIcon({ provider }) {
  return (
    <span aria-hidden="true" className="grid h-5 w-5 shrink-0 place-items-center type-action-small text-ink-secondary">
      {provider === "discord" ? "D" : "G"}
    </span>
  );
}

// Sign in or create an account: the sign-in dialog and the /account page both
// use it. Providers come first (one tap); email follows. `authMode` picks the
// starting tab: saving a guest profile starts on Create account.
export function AccountAuthForm({
  authOptions,
  authMode: initialAuthMode = "signIn",
  onEmailSignIn,
  onEmailSignUp,
  onSignInProvider,
  onContinueAsGuest,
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
          <EmailAuthModeToggle value={authMode} onChange={setAuthMode} />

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
            {authMode === "signUp" ? "Create account" : "Sign in"}
          </Button>
        </form>
      ) : null}

      <InlineFormError message={error} />

      {onContinueAsGuest ? (
        <Button
          type="button"
          variant="ghost"
          size="md"
          className="w-full"
          disabled={Boolean(submitting)}
          onClick={onContinueAsGuest}
        >
          Continue as guest
        </Button>
      ) : null}
    </div>
  );
}

// Before a first game: the avatar is optional, so emoji and colour wait
// behind it, in the same pickers Edit profile shows in place.
function AvatarChoice({ emoji, color, onEmojiChange, onColorChange }) {
  const [isPickerOpen, setPickerOpen] = useState(false);

  return (
    <Popover
      open={isPickerOpen}
      onOpenChange={setPickerOpen}
      triggerAriaLabel="Choose emoji and colour"
      triggerClassName="settlehex-ui-focus group mx-auto flex flex-col items-center rounded-small"
      triggerContent={
        <>
          <ProfileAvatar
            emoji={emoji}
            color={color}
            className="transition group-hover:-translate-y-0.5 motion-reduce:transition-none"
          />
          <span className="mt-ui-2 type-caption text-ink-secondary">
            Emoji and colour · optional
          </span>
        </>
      }
      className="w-[22rem] max-w-[calc(100vw-2rem)] p-ui-4"
    >
      <ProfileAppearance
        emoji={emoji}
        color={color}
        onEmojiChange={onEmojiChange}
        onColorChange={onColorChange}
      />
    </Popover>
  );
}

function PlayUsernameForm({
  intent,
  identity,
  onPlayUsernameSubmit,
  onSwitchToAuth,
}) {
  const suggestedIdentity = useRef(buildSuggestedGuestIdentity()).current;
  const [name, setName] = useState(identity.name || suggestedIdentity.name);
  const [emoji, setEmoji] = useState(identity.emoji || suggestedIdentity.emoji);
  const [color, setColor] = useState(
    normalizePlayerColorId(identity.color || suggestedIdentity.color)
  );
  const [attempted, setAttempted] = useState(false);
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const inputRef = useRef(null);
  const trimmedName = name.trim();
  const problem = attempted || trimmedName ? getUsernameProblem(name) : "";
  const copy = getPlayCopy(intent, problem ? "" : trimmedName);

  useEffect(() => {
    inputRef.current?.focus();
    inputRef.current?.select();
  }, []);

  const handleSubmit = async (event) => {
    event.preventDefault();
    setAttempted(true);
    if (getUsernameProblem(name)) {
      inputRef.current?.focus();
      return;
    }

    setSubmitting(true);
    setError("");

    try {
      await onPlayUsernameSubmit({
        name: trimmedName,
        usernameSource:
          trimmedName === suggestedIdentity.name ? "generated" : "custom",
        emoji,
        color: normalizePlayerColorId(color),
      });
    } catch (err) {
      setError(describeFailure(err, "Your profile wasn't created. Try again."));
      setSubmitting(false);
    }
  };

  return (
    <form className="grid gap-ui-4" onSubmit={handleSubmit} noValidate>
      <div className="grid gap-ui-3 text-center">
        <AvatarChoice
          emoji={emoji}
          color={color}
          onEmojiChange={setEmoji}
          onColorChange={(nextColor) => setColor(normalizePlayerColorId(nextColor))}
        />
        <p className="mx-auto max-w-[19rem] type-body-small text-ink-secondary">
          This creates a guest profile on this browser. You can save it later.
        </p>
      </div>

      <UsernameField ref={inputRef} value={name} onChange={setName} problem={problem} />

      <Button pending={submitting} pendingLabel="Creating profile…"
        type="submit"
        size="lg"
        className={`w-full whitespace-normal break-words ${styles.playAction}`}
        disabled={submitting}
      >
        {copy.cta}
      </Button>

      <InlineFormError message={error} />

      <Button
        type="button"
        variant="ghost"
        size="md"
        className="w-full"
        disabled={submitting}
        onClick={onSwitchToAuth}
      >
        Sign in instead
      </Button>
    </form>
  );
}

export function AccountEntryModal({
  open,
  mode,
  intent = "online",
  identity = {},
  authOptions = { emailPassword: true, socialProviders: [] },
  onClose,
  onSwitchToAuth,
  onPlayUsernameSubmit,
  onEmailSignIn,
  onEmailSignUp,
  onSignInProvider,
  onContinueAsGuest,
}) {
  const isPlayMode = mode === "play-username";
  const playCopy = getPlayCopy(intent, identity.name);
  const copy = isPlayMode
    ? {
        title: playCopy.title,
        description: null,
      }
    : MODE_COPY[mode] ?? MODE_COPY["auth-first"];

  const handleOpenChange = (nextOpen) => {
    if (!nextOpen) onClose();
  };

  return (
    <Dialog
      open={open}
      onOpenChange={handleOpenChange}
      title={copy.title}
      description={copy.description}
      maxWidthClassName="max-w-md"
      className={`p-ui-5 sm:p-ui-6 ${styles.entry}`}
    >
      <ResizeRegion>
        {isPlayMode ? (
          <PlayUsernameForm
            intent={intent}
            identity={identity}
            onPlayUsernameSubmit={onPlayUsernameSubmit}
            onSwitchToAuth={onSwitchToAuth}
          />
        ) : (
          <AccountAuthForm
            key={mode}
            authMode={copy.authMode}
            authOptions={authOptions}
            onEmailSignIn={onEmailSignIn}
            onEmailSignUp={onEmailSignUp}
            onSignInProvider={onSignInProvider}
            onContinueAsGuest={onContinueAsGuest}
          />
        )}
      </ResizeRegion>
    </Dialog>
  );
}
