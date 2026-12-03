import React from "react";
import { CpuChipIcon } from "@heroicons/react/24/outline";
import { cn } from "../../ui/cn";
import { SETTLEHEX_TABLE_BACKGROUND } from "../theme/backgrounds";
import { getPlayerColorOption, getPlayerNameHex } from "../theme/playerColors.js";

// Thin page chrome: the table background and a centred column. Kept in one
// place so the shared page kit can replace it without touching the views.
export function ProfilePageFrame({ children }) {
  return (
    <main className="min-h-screen px-ui-3 py-ui-6 text-ink-primary sm:px-ui-4 sm:py-ui-10" style={{ background: SETTLEHEX_TABLE_BACKGROUND }}>
      <div className="mx-auto flex max-w-5xl flex-col gap-ui-3 sm:gap-ui-6">{children}</div>
    </main>
  );
}

const AVATAR_SIZES = {
  profile: "h-16 w-16 sm:h-[4.5rem] sm:w-[4.5rem]",
  header: "h-12 w-12 sm:h-14 sm:w-14",
  row: "h-9 w-9 md:h-8 md:w-8",
};

// Identity avatar: the player's emoji on their colour. Bots have no emoji and
// get a neutral chip icon.
export function ProfileAvatar({ emoji, color, size = "profile", className }) {
  // Same identity treatment as the account menu avatar: the colour's gradient.
  const hasIdentity = Boolean(emoji && getPlayerNameHex(color));
  return (
    <span
      aria-hidden="true"
      data-avatar-color={hasIdentity ? getPlayerColorOption(color).id : undefined}
      className={cn(
        "flex shrink-0 items-center justify-center rounded-pill",
        size === "row" ? "type-section" : "settlehex-ui-avatar-profile",
        hasIdentity ? `bg-gradient-to-br ${getPlayerColorOption(color).gradient}` : "bg-surface-inset text-ink-secondary",
        AVATAR_SIZES[size],
        className
      )}
    >
      {emoji ? <span>{emoji}</span> : <CpuChipIcon className="h-1/2 w-1/2" />}
    </span>
  );
}

const LINK_BUTTON_VARIANTS = {
  primary: "settlehex-ui-button-primary",
  secondary: "settlehex-ui-button-secondary",
};

// Navigation styled as Button (sm). Button itself always renders <button>.
export function ProfileLinkButton({ href, variant = "secondary", className, children, ...props }) {
  return (
    <a
      href={href}
      className={cn(
        "settlehex-ui-button settlehex-ui-focus inline-flex min-h-[2.75rem] items-center justify-center px-ui-4 py-ui-2 type-action-small",
        LINK_BUTTON_VARIANTS[variant],
        className
      )}
      {...props}
    >
      <span className="relative z-10">{children}</span>
    </a>
  );
}

export function ResultChip({ result, className, children }) {
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-pill px-ui-2.5 py-ui-0.5 type-caption",
        result === "win" ? "bg-surface-positive text-ink-positive" : "bg-surface-solid text-ink-secondary",
        className
      )}
    >
      {children}
    </span>
  );
}
