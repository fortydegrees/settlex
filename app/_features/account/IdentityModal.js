"use client";

import React, { useEffect, useRef, useState } from "react";
import { Button } from "../../ui/Button";
import { ResizeRegion } from "../../ui/ResizeRegion";
import { Dialog } from "../../ui/Dialog";
import { DEFAULT_AVATAR_EMOJI, LEGACY_GUEST_AVATAR_EMOJI } from "../../../lib/shared/playerIdentity";
import { normalizePlayerColorId } from "../theme/playerColors";
import { EmojiBrowser } from "./AvatarEmojiPicker";
import { ProfileAvatar } from "../profile/ProfileParts.jsx";
import { buildSuggestedPlayerIdentity } from "./playerIdentityStorage";
import {
  ProfileAppearance,
  InlineFormError,
  UsernameField,
  describeFailure,
  getUsernameProblem,
} from "./ProfileFields";

function ProfileEditForm({ inputRef, onSubmit, onUseAnotherEmail, initialName, initialEmoji, initialColor, setup, ranked }) {
  const [suggestedIdentity] = useState(buildSuggestedPlayerIdentity);
  const [name, setName] = useState(setup ? "" : initialName || "");
  const [emoji, setEmoji] = useState(() =>
    setup && initialEmoji === LEGACY_GUEST_AVATAR_EMOJI ? DEFAULT_AVATAR_EMOJI : initialEmoji || suggestedIdentity.emoji
  );
  const [color, setColor] = useState(
    () => (initialColor ? normalizePlayerColorId(initialColor) : "") || suggestedIdentity.color
  );
  const [attempted, setAttempted] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const browseRef = useRef(null);
  const [emojiGroups, setEmojiGroups] = useState(null);
  const returningFromBrowser = useRef(false);
  const trimmedName = name.trim();
  // A typed mistake shows straight away; an empty field only once Save is pressed.
  const problem = attempted || trimmedName ? getUsernameProblem(name) : "";

  useEffect(() => {
    if (!emojiGroups && returningFromBrowser.current) {
      returningFromBrowser.current = false;
      browseRef.current?.focus();
    }
  }, [emojiGroups]);

  // Keep the profile draft here while the catalogue replaces the form.
  // Searching or picking an emoji must never submit the profile.
  if (emojiGroups) {
    const back = () => {
      returningFromBrowser.current = true;
      setEmojiGroups(null);
    };
    return <EmojiBrowser groups={emojiGroups} value={emoji} onBack={back}
      onPick={(next) => { setEmoji(next); back(); }} />;
  }

  const handleSubmit = async (event) => {
    event.preventDefault();
    if (saving) return;
    setAttempted(true);
    if (getUsernameProblem(name)) {
      inputRef.current?.focus();
      return;
    }
    setSaving(true);
    setError("");
    try {
      await onSubmit({
        name: trimmedName,
        emoji,
        color: normalizePlayerColorId(color),
      });
    } catch (err) {
      setError(describeFailure(err, "Your profile wasn't saved. Try again."));
      setSaving(false);
    }
  };

  return (
    <form className="grid gap-ui-5" onSubmit={handleSubmit} noValidate>
      <fieldset className="grid min-w-0 gap-ui-5" disabled={saving}>
        <div className="flex items-start gap-ui-4">
          {/* Live preview: the same avatar the profile page and menu show. */}
          <ProfileAvatar emoji={emoji} color={color} className="mt-ui-6" />
          <UsernameField
            ref={inputRef}
            value={name}
            onChange={setName}
            problem={problem}
            className="min-w-0 flex-1"
          />
        </div>

        <ProfileAppearance
          emoji={emoji}
          color={color}
          onEmojiChange={setEmoji}
          browseRef={browseRef}
          onBrowse={setEmojiGroups}
          onColorChange={setup ? undefined : (next) => setColor(normalizePlayerColorId(next))}
        />
      </fieldset>

      <Button type="submit" size="lg" className="w-full" pending={saving} pendingLabel="Saving…" disabled={saving}>
        {ranked ? "Save and play" : setup ? "Done" : "Save"}
      </Button>

      {onUseAnotherEmail && (
        <Button variant="ghost" className="w-full" disabled={saving} onClick={onUseAnotherEmail}>
          Use another email
        </Button>
      )}
      <InlineFormError message={error} />
    </form>
  );
}

// New player setup and profile editing in account settings.
// `onSubmit` saves and closes; if it throws, the message shows in the form.
export function IdentityModal({ open = true, onClose, setup = false, ...props }) {
  // Let the dialog record the trigger before focusing the username.
  const inputRef = useRef(null);
  return (
    <Dialog
      open={open}
      initialFocus={inputRef}
      onOpenChange={(next) => {
        if (!next) onClose?.();
      }}
      title={setup ? "Your profile" : "Edit profile"}
      showClose
      maxWidthClassName="max-w-md"
    >
      <ResizeRegion>
        <ProfileEditForm {...props} setup={setup} inputRef={inputRef} />
      </ResizeRegion>
    </Dialog>
  );
}
