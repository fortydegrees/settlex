import React from "react";
import { EMOJI_OPTIONS } from "./playerIdentityStorage";

const bundledAvatars = new Set([...EMOJI_OPTIONS, "🤖"]);

export function PlayerAvatarEmoji({ emoji }) {
  if (!bundledAvatars.has(emoji)) return emoji || null;

  const codePoint = emoji.codePointAt(0).toString(16);
  return (
    // Serve the original scalable artwork directly.
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={`/svgs/avatars/${codePoint}.svg`}
      alt=""
      width={32}
      height={32}
      className="settlehex-ui-avatar-emoji"
      decoding="async"
      draggable={false}
    />
  );
}
