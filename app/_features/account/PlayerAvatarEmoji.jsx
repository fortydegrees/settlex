import React from "react";
import { LEGACY_GUEST_AVATAR_EMOJI } from "../../../lib/shared/playerIdentity";
import { EMOJI_OPTIONS } from "./playerIdentityStorage";
import sheets from "./fluentAvatars.json";

const bundledAvatars = new Set([...EMOJI_OPTIONS, LEGACY_GUEST_AVATAR_EMOJI, "🤖"]);

// The 6-column sheets group choices by picker page. Only the sheet for a
// visible avatar is requested. Keep every part of a sequence except VS16.
const artwork = new Map();
for (const [name, emoji] of Object.entries(sheets)) {
  const rows = Math.ceil(emoji.length / 6);
  emoji.forEach((symbol, index) => {
    const x = (index % 6) * 20;
    const y = rows === 1 ? 0 : Math.floor(index / 6) * 100 / (rows - 1);
    artwork.set(symbol, {
      backgroundImage: `url(/svgs/avatars/fluent/${name}.webp)`,
      backgroundSize: `600% ${rows * 100}%`,
      backgroundPosition: `${x}% ${y}%`,
    });
  });
}

export function PlayerAvatarEmoji({ emoji }) {
  if (!bundledAvatars.has(emoji)) {
    const style = typeof emoji === "string" && artwork.get(emoji.replaceAll("\uFE0F", ""));
    if (!style) return emoji || null;
    return <span aria-hidden="true" className="settlehex-ui-avatar-emoji" style={style} />;
  }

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
