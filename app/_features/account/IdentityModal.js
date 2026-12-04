"use client";

import React, { useEffect, useRef, useState } from "react";
import { Button } from "../../ui/Button";
import { Dialog } from "../../ui/Dialog";
import { normalizePlayerColorId } from "../theme/playerColors";
import { ProfileAvatar } from "../profile/ProfileParts.jsx";
import { buildSuggestedGuestIdentity } from "./playerIdentityStorage";
import {
  ProfileAppearance,
  InlineFormError,
  UsernameField,
  describeFailure,
  getUsernameProblem,
} from "./ProfileFields";

function ProfileEditForm({ onSubmit, initialName, initialEmoji, initialColor }) {
  const suggestedIdentity = useRef(buildSuggestedGuestIdentity()).current;
  const [name, setName] = useState(initialName || suggestedIdentity.name);
  const [emoji, setEmoji] = useState(() => initialEmoji || suggestedIdentity.emoji);
  const [color, setColor] = useState(
    () => (initialColor ? normalizePlayerColorId(initialColor) : "") || suggestedIdentity.color
  );
  const [attempted, setAttempted] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const inputRef = useRef(null);
  const trimmedName = name.trim();
  // A typed mistake shows straight away; an empty field only once Save is pressed.
  const problem = attempted || trimmedName ? getUsernameProblem(name) : "";

  useEffect(() => {
    inputRef.current?.focus();
  }, []);

  const handleSubmit = async (event) => {
    event.preventDefault();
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
        usernameSource: trimmedName === suggestedIdentity.name ? "generated" : "custom",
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
        onColorChange={(next) => setColor(normalizePlayerColorId(next))}
      />

      <Button type="submit" size="lg" className="w-full" pending={saving} pendingLabel="Saving…" disabled={saving}>
        Save
      </Button>

      <InlineFormError message={error} />
    </form>
  );
}

// "Edit profile" in the account menu, for guests and signed-in players alike.
// `onSubmit` saves and closes; if it throws, the message shows in the form.
export function IdentityModal({ open = true, onClose, ...props }) {
  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next) onClose?.();
      }}
      title="Edit profile"
      description="This is how other players see you."
      maxWidthClassName="max-w-md"
    >
      <ProfileEditForm {...props} />
    </Dialog>
  );
}
