"use client";

import React from "react";
import { Input } from "../../ui/Input";
import { Presence } from "../../ui/Presence";
import { SwatchPicker } from "../../ui/SwatchPicker";
import { ToggleButton } from "../../ui/ToggleButton";
import { MAX_USERNAME_LENGTH as USERNAME_MAX_LENGTH, USERNAME_PATTERN } from "../../../lib/shared/username";
import { PLAYER_COLOR_PICKER_OPTIONS } from "../theme/playerColors";
import { PlayerAvatarEmoji } from "./PlayerAvatarEmoji";
import { EMOJI_OPTIONS } from "./playerIdentityStorage";

// The pieces of the one profile editor: what other players see of you (emoji
// on your colour, and your username). "Edit profile" shows them all; choosing a
// username before a first game tucks the emoji and colour behind the avatar.

export { USERNAME_MAX_LENGTH };
export const USERNAME_HINT = `Letters, numbers and underscores, up to ${USERNAME_MAX_LENGTH}.`;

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
  return "";
}

// Emoji and colour, chosen in place. Both are toggle groups that mark the
// current choice with the same swatch ring.
export function ProfileAppearance({ emoji, color, onEmojiChange, onColorChange }) {
  return (
    <div className="grid gap-ui-4">
      <fieldset className="grid gap-ui-2">
        <legend className="mb-ui-2 type-label text-ink-secondary">Emoji</legend>
        <div className="grid grid-cols-8 gap-ui-1">
          {EMOJI_OPTIONS.map((option) => (
            <ToggleButton
              key={option}
              pressed={emoji === option}
              onPressedChange={() => onEmojiChange(option)}
              aria-label={`Emoji ${option}`}
              appearance="swatch"
              className="grid aspect-square w-full max-w-[2.75rem] place-items-center justify-self-center rounded-small"
            >
              <span className="settlehex-ui-emoji-option" aria-hidden="true"><PlayerAvatarEmoji emoji={option} /></span>
            </ToggleButton>
          ))}
        </div>
      </fieldset>
      <fieldset className="grid gap-ui-2">
        <legend className="mb-ui-2 type-label text-ink-secondary">Colour</legend>
        <SwatchPicker
          compact
          options={PLAYER_COLOR_PICKER_OPTIONS}
          value={color}
          onChange={onColorChange}
        />
      </fieldset>
    </div>
  );
}

// The username field with its rules underneath; a problem (from
// getUsernameProblem) takes the hint's place in the danger ink.
export const UsernameField = React.forwardRef(function UsernameField(
  { value, onChange, problem = "", className = "" },
  ref
) {
  const hintId = React.useId();
  return (
    <label className={`grid gap-ui-2 type-label text-ink-secondary ${className}`}>
      Username
      <Input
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
    </label>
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
