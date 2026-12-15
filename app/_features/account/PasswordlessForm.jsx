"use client";

import React, { useEffect, useRef, useState } from "react";
import { ChevronLeftIcon, EnvelopeIcon } from "@heroicons/react/24/outline";
import { BrandWordmark } from "../../ui/DisplayText";
import { Button } from "../../ui/Button";
import { IconButton } from "../../ui/IconButton";
import { Input } from "../../ui/Input";
import { Presence } from "../../ui/Presence";
import { ProfileAvatar } from "../profile/ProfileParts";
import { ProviderIcon } from "./ProviderIcon";
import { describeFailure } from "./ProfileFields";
import styles from "./PasswordlessForm.module.css";

const METHODS = [["google", "Google"], ["discord", "Discord"]];

function Resend({ until, onSend }) {
  const [now, setNow] = useState(Date.now);
  const seconds = Math.ceil((until - now) / 1000);
  const counting = seconds > 0;
  useEffect(() => {
    if (!counting) return;
    const timer = setInterval(() => setNow(Date.now()), 500);
    return () => clearInterval(timer);
  }, [counting]);
  return counting ? <span>Resend in {seconds}s</span> : (
    <Button onClick={onSend} variant="ghost" size="sm">Resend email</Button>
  );
}

export function WelcomePlayer({ player, onClose }) {
  useEffect(() => {
    const timer = setTimeout(onClose, 1800);
    return () => clearTimeout(timer);
  }, [onClose]);
  return (
    <div role="status" className="flex items-center justify-center gap-ui-2 type-label text-ink-primary">
      <ProfileAvatar emoji={player.avatarEmoji} color={player.avatarColor} size="row" />
      <span className="truncate">{player.currentUsername}</span>
    </div>
  );
}

export function PasswordlessForm({
  authOptions, onSendCode, onVerifyCode, onSignInProvider, focusEmail, ranked, emailLink, onConfirmLink,
}) {
  const providers = METHODS.filter(([id]) => authOptions.socialProviders.includes(id));
  const [email, setEmail] = useState("");
  const [sent, setSent] = useState(null);
  const [checking, setChecking] = useState(false);
  const [code, setCode] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState("");
  const pending = useRef(false);
  const address = useRef(null);
  const input = useRef(null);
  const refocus = useRef(focusEmail);
  useEffect(() => {
    if (checking) input.current?.focus();
    else if (refocus.current) address.current?.focus();
  }, [checking]);

  async function submit(action, digits) {
    if (pending.current) return;
    const normalized = email.trim().toLowerCase();
    setError("");
    if (action === "send") {
      if (address.current?.validity.typeMismatch || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(normalized)) {
        setError("Enter a valid email.");
        address.current?.focus();
        return;
      }
      if (sent?.email === normalized && sent.until > Date.now()) {
        setChecking(true);
        return;
      }
    }
    pending.current = true;
    setBusy(action);
    try {
      if (action === "send") {
        await onSendCode(normalized);
        setSent({ email: normalized, until: Date.now() + 30000 });
        setCode("");
        setChecking(true);
        input.current?.focus();
      } else if (action === "verify") {
        await onVerifyCode({ email: sent.email, otp: digits });
      } else {
        await onSignInProvider(action);
        return;
      }
    } catch (err) {
      setError(describeFailure(err, "Couldn't log in. Try again."));
      if (action === "verify") {
        input.current?.focus();
        input.current?.select();
      }
    }
    pending.current = false;
    setBusy("");
  }

  function check(value) {
    if (pending.current) return;
    const digits = value.replace(/\D/g, "").slice(0, 6);
    setCode(digits);
    setError("");
    if (digits.length === 6) void submit("verify", digits);
  }

  if (emailLink?.pending) return (
    <div role="status" className="flex items-center justify-center gap-ui-2 px-ui-8 type-label">
      <span className="settlehex-ui-spinner" aria-hidden="true" />Logging in…
    </div>
  );
  if (emailLink?.email) return (
    <div className="grid gap-ui-4 text-center">
      <h2 className="px-ui-8 type-title text-ink-primary">Log in to SettleHex?</h2>
      <p className="break-all type-label text-ink-secondary">{emailLink.email}</p>
      <Button size="lg" onClick={onConfirmLink}>Log in</Button>
    </div>
  );

  // Fold the space above the message with the text. A separate grid row
  // would add/remove a full gap in a single frame.
  const feedback = (
    <Presence show={Boolean(error)} collapse>
      <p role="alert" className={`${checking ? "pt-ui-3" : "pt-ui-4"} type-body-small text-ink-danger`}>{error}</p>
    </Presence>
  );
  if (checking) return (
    <div key="code" className="grid gap-ui-3 text-center">
      <IconButton aria-label="Change email" variant="ghost" disabled={Boolean(busy)}
        className="!absolute left-ui-3 top-ui-3" onClick={() => {
          refocus.current = true;
          setChecking(false);
          setError("");
          setCode("");
        }}>
        <ChevronLeftIcon aria-hidden="true" />
      </IconButton>
      <h2 className="px-ui-8 type-title text-ink-primary">Check email</h2>
      <p className="type-body-small text-ink-secondary">
        Use the link or code sent to<br />
        <strong className="break-all text-ink-primary">{sent.email}</strong>
      </p>
      <div>
        <Input ref={input} autoComplete="one-time-code" type="text" inputMode="numeric"
          aria-label="6-digit code" aria-invalid={Boolean(error)} readOnly={Boolean(busy)}
          value={code} className={`type-verification-code ${styles.code}`} placeholder="000000"
          onChange={(event) => check(event.target.value)}
          onPaste={(event) => { event.preventDefault(); check(event.clipboardData.getData("text")); }} />
        {feedback}
      </div>
      <div className="flex min-h-[2.75rem] items-center justify-center type-label text-ink-secondary">
        {busy ? (
          <span role="status" className="inline-flex items-center gap-ui-2">
            <span className="settlehex-ui-spinner" aria-hidden="true" />
            {busy === "verify" ? "Checking…" : "Sending…"}
          </span>
        ) : <Resend until={sent.until} onSend={() => submit("send")} />}
      </div>
    </div>
  );

  return (
    <form key="entry" className="grid gap-ui-4" noValidate
      onSubmit={(event) => { event.preventDefault(); void submit("send"); }}>
      <div className="text-center">
        <div className="settlehex-ui-brand-heading settlehex-ui-brand-heading-compact my-ui-1">
          <BrandWordmark />
        </div>
        <Presence show={Boolean(emailLink?.error && !email)} collapse>
          <p role="alert" className="pt-ui-4 type-body-small text-ink-danger">{emailLink?.error}</p>
        </Presence>
      </div>
      {ranked && <p className="text-center type-body-small text-ink-secondary">Log in to play ranked.</p>}
      {providers.length > 0 && (
        <>
          <div className="grid gap-ui-2">
            {providers.map(([id, label]) => (
              <Button key={id} variant="secondary" className={styles.provider} pending={busy === id}
                disabled={Boolean(busy)} pendingLabel={`Opening ${label}…`} onClick={() => submit(id)}>
                <ProviderIcon provider={id} />
                <span className="min-w-[9.25rem] text-left">Continue with {label}</span>
              </Button>
            ))}
          </div>
          <div className="flex items-center gap-ui-3 type-caption text-ink-muted" aria-hidden="true">
            <span className="h-px flex-1 bg-edge-subtle" />or<span className="h-px flex-1 bg-edge-subtle" />
          </div>
        </>
      )}
      <div>
        <label className="grid gap-ui-2 type-label text-ink-primary">
          Email
          <span className="relative">
            <EnvelopeIcon aria-hidden="true" className="pointer-events-none absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-ink-muted" />
            <Input ref={address} type="email" autoComplete="email" maxLength={254} value={email}
              readOnly={Boolean(busy)} placeholder="you@example.com" className="pl-ui-12"
              onChange={(event) => { setEmail(event.target.value); setError(""); }} />
          </span>
        </label>
        {feedback}
      </div>
      <Button type="submit" size="lg" pending={busy === "send"} disabled={Boolean(busy)} pendingLabel="Sending…">
        Continue with email
      </Button>
    </form>
  );
}
