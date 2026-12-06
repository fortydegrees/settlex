"use client";

import React, { useEffect, useRef, useState } from "react";
import { Button } from "../../ui/Button";
import { Dialog } from "../../ui/Dialog";
import { IconButton } from "../../ui/IconButton";
import { Input } from "../../ui/Input";
import { Popover } from "../../ui/Popover";
import { SwatchPicker } from "../../ui/SwatchPicker";
import { ToggleButton } from "../../ui/ToggleButton";
import {
  PLAYER_COLOR_PICKER_OPTIONS,
  getPlayerColorOption,
  normalizePlayerColorId,
} from "../theme/playerColors";
import {
  EMOJI_OPTIONS,
  buildSuggestedGuestIdentity,
} from "./playerIdentityStorage";

export function EmojiPicker({ value, onChange, colorGradient }) {
  const [isOpen, setIsOpen] = useState(false);
  const [slideDir, setSlideDir] = useState(0);
  const [slideKey, setSlideKey] = useState(0);
  const idx = EMOJI_OPTIONS.indexOf(value);
  const currentIdx = idx >= 0 ? idx : 0;

  const navigate = (direction) => {
    const nextIndex = (currentIdx + direction + EMOJI_OPTIONS.length) % EMOJI_OPTIONS.length;
    setSlideDir(direction);
    setSlideKey((current) => current + 1);
    onChange(EMOJI_OPTIONS[nextIndex]);
  };

  const slideAnim =
    slideDir > 0
      ? "emojiSlideFromRight 0.35s cubic-bezier(0.34, 1.56, 0.64, 1)"
      : slideDir < 0
      ? "emojiSlideFromLeft 0.35s cubic-bezier(0.34, 1.56, 0.64, 1)"
      : "none";

  return (
    <div className="relative flex flex-col items-center">
      <div className="relative flex items-center gap-ui-4">
        <IconButton
          aria-label="Previous emoji"
          onClick={() => navigate(-1)}
        >
          &#8249;
        </IconButton>

        <Popover
          open={isOpen}
          onOpenChange={setIsOpen}
          triggerAriaLabel="Browse emoji options"
          triggerClassName="settlehex-ui-focus group relative flex flex-col items-center rounded-small"
          triggerContent={
            <>
              <span
                className={`settlehex-ui-avatar-preview relative flex h-20 w-20 items-center justify-center overflow-hidden rounded-panel bg-gradient-to-t ${colorGradient || ""}`}
              >
                <span
                  className="relative z-10 block motion-reduce:!animate-none"
                  style={{ animation: "emojiBounce 2s ease-in-out infinite" }}
                >
                  <span
                    key={slideKey}
                    className="block motion-reduce:!animate-none"
                    style={{ animation: slideAnim, display: "inline-block" }}
                  >
                    {value}
                  </span>
                </span>
                <div
                  className="settlehex-ui-emoji-shadow absolute bottom-2 inset-x-0 mx-auto h-2 w-10 rounded-pill motion-reduce:!animate-none"
                  style={{
                    animation: "emojiShadow 2s ease-in-out infinite",
                  }}
                />
              </span>
              <span className="mt-ui-2 block type-caption text-ink-secondary">
                Browse emoji
              </span>
            </>
          }
        >
          <div className="grid grid-cols-4 gap-ui-1.5">
            {/* Select: the shared toggle marks the current emoji with the same
                ring as the colour swatches beside it (the HUD's white fill
                would vanish on this white popover). Picking the current one
                again just closes the grid. */}
            {EMOJI_OPTIONS.map((emojiOption) => (
              <ToggleButton
                key={emojiOption}
                pressed={value === emojiOption}
                onPressedChange={() => {
                  onChange(emojiOption);
                  setIsOpen(false);
                }}
                aria-label={`Emoji ${emojiOption}`}
                appearance="swatch"
                className="grid h-12 w-12 place-items-center rounded-small"
              >
                <span className="settlehex-ui-emoji-option" aria-hidden="true">{emojiOption}</span>
              </ToggleButton>
            ))}
          </div>
        </Popover>

        <IconButton
          aria-label="Next emoji"
          onClick={() => navigate(1)}
        >
          &#8250;
        </IconButton>
      </div>
    </div>
  );
}

function IdentityForm({
  onSubmit,
  initialName,
  initialEmoji,
  initialColor,
}) {
  const suggestedIdentity = useRef(buildSuggestedGuestIdentity()).current;
  const [name, setName] = useState(initialName || suggestedIdentity.name);
  const [emoji, setEmoji] = useState(() => initialEmoji || suggestedIdentity.emoji);
  const [color, setColor] = useState(
    () =>
      (initialColor ? normalizePlayerColorId(initialColor) : "") ||
      suggestedIdentity.color
  );
  const inputRef = useRef(null);

  useEffect(() => {
    inputRef.current?.focus();
  }, []);

  const handleSubmit = (event) => {
    event.preventDefault();
    if (!name.trim()) return;
    onSubmit({
      name: name.trim(),
      usernameSource:
        name.trim() === suggestedIdentity.name ? "generated" : "custom",
      emoji,
      color: normalizePlayerColorId(color),
    });
  };

  return (
    <>
      <form className="grid gap-ui-4" onSubmit={handleSubmit}>
        <div>
          <EmojiPicker
            value={emoji}
            onChange={setEmoji}
            colorGradient={getPlayerColorOption(color).gradient}
          />
        </div>

        <SwatchPicker
          options={PLAYER_COLOR_PICKER_OPTIONS}
          value={color}
          onChange={setColor}
        />

        <label className="grid gap-ui-2 type-label text-ink-secondary">
          Player name
          <Input
            ref={inputRef}
            value={name}
            onChange={(event) => setName(event.target.value)}
            aria-label="Player name"
            placeholder="Your name"
            autoComplete="nickname"
            maxLength={28}
            pattern="[A-Za-z0-9_]+"
            title="Use English letters, numbers, and underscores only."
            required
            className="text-center"
          />
        </label>

        <Button
          type="submit"
          disabled={!name.trim()}
          size="lg"
          className="w-full"
        >
          Let&apos;s go!
        </Button>
      </form>
      <style>{`
        @keyframes emojiBounce {
          0%, 100% { transform: translateY(0); }
          50% { transform: translateY(-5px); }
        }
        @keyframes emojiShadow {
          0%, 100% { transform: scaleX(1); opacity: 1; }
          50% { transform: scaleX(0.7); opacity: 0.5; }
        }
        @keyframes emojiSlideFromRight {
          0% { transform: translateX(24px); opacity: 0; }
          100% { transform: translateX(0); opacity: 1; }
        }
        @keyframes emojiSlideFromLeft {
          0% { transform: translateX(-24px); opacity: 0; }
          100% { transform: translateX(0); opacity: 1; }
        }
      `}</style>
    </>
  );
}

export function IdentityModal({ open = true, onClose, ...props }) {
  return <Dialog open={open} onOpenChange={(next) => { if (!next) onClose?.(); }}
    title="Pick a username" description="Choose the emoji, color, and name you want to take into the match." maxWidthClassName="max-w-sm">
    <IdentityForm {...props} />
  </Dialog>;
}
