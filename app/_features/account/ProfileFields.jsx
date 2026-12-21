"use client";

import React from "react";
import { Input } from "../../ui/Input";
import { Presence } from "../../ui/Presence";
import { SwatchPicker } from "../../ui/SwatchPicker";
import { AvatarEmojiPicker } from "./AvatarEmojiPicker";
import { MAX_USERNAME_LENGTH as USERNAME_MAX_LENGTH, USERNAME_PATTERN } from "../../../lib/shared/username";
import { containsSlur } from "../../../lib/shared/chatModeration";
import { PLAYER_COLOR_PICKER_OPTIONS } from "../theme/playerColors";

// Signup offers a username and emoji. Account settings also offer colour.

export { USERNAME_MAX_LENGTH };
export const USERNAME_HINT = `Up to ${USERNAME_MAX_LENGTH} letters, numbers or underscores.`;

// The server's username rules (lib/server/accounts/normalizeUsername.js), said
// before the round trip. Returns the message to show, or "" when it's fine.
export function getUsernameProblem(name) {
  const trimmed = String(name ?? "").trim();
  if (!trimmed) return "Enter a username.";
  if (trimmed.length > USERNAME_MAX_LENGTH) {
    return `Use ${USERNAME_MAX_LENGTH} characters or fewer.`;
  }
  if (!USERNAME_PATTERN.test(trimmed)) {
    return "Use only letters, numbers and underscores.";
  }
  if (containsSlur(trimmed)) return "Choose another username.";
  return "";
}

// Emoji and colour, chosen in place. Both are toggle groups that mark the
// current choice with the same swatch ring.
export function ProfileAppearance({ emoji, color, onEmojiChange, onColorChange, onBrowse, browseRef }) {
  return (
    <div className="grid gap-ui-4">
      <AvatarEmojiPicker value={emoji} onChange={onEmojiChange} onBrowse={onBrowse} browseRef={browseRef} />
      {onColorChange ? (
        <fieldset className="grid gap-ui-2">
          <legend className="mb-ui-2 type-label text-ink-secondary">Colour</legend>
          <SwatchPicker
            compact
            options={PLAYER_COLOR_PICKER_OPTIONS}
            value={color}
            onChange={onColorChange}
          />
        </fieldset>
      ) : null}
    </div>
  );
}

// The username field with its rules underneath; a problem (from
// getUsernameProblem) takes the hint's place in the danger ink.
export const UsernameField = React.forwardRef(function UsernameField(
  { value, onChange, problem = "", className = "" },
  ref
) {
  const inputId = React.useId();
  const hintId = React.useId();
  return (
    <div className={`grid gap-ui-2 type-label text-ink-secondary ${className}`}>
      <label htmlFor={inputId}>Username</label>
      <Input
        id={inputId}
        ref={ref}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        aria-describedby={hintId}
        aria-invalid={problem ? true : undefined}
        placeholder="Username"
        autoComplete="nickname"
        autoCapitalize="off"
        spellCheck={false}
        maxLength={USERNAME_MAX_LENGTH}
      />
      <span id={hintId} className={`type-caption ${problem ? "text-ink-danger" : "text-ink-muted"}`}>
        {problem || USERNAME_HINT}
      </span>
    </div>
  );
});

// What to tell the player when a save or sign-in fails: the server's own
// message, except when the request never arrived (the browser's raw
// "Failed to fetch" means nothing to a player).
export function describeFailure(error, fallback) {
  if (error instanceof TypeError) return "Couldn't reach SettleHex. Check your connection and try again.";
  return error?.message || fallback;
}

// A form-level failure (a refused username, a failed sign-in), under the form.
export function InlineFormError({ message }) {
  return (
    <Presence show={Boolean(message)}>
      <div role="alert" className="settlehex-ui-inline-error px-ui-4 py-ui-3 type-body-small">
        {message}
      </div>
    </Presence>
  );
}
