"use client";

import Link from "next/link";
import { useId, useState } from "react";
import {
  BellIcon,
  UserCircleIcon,
  ChevronDownIcon,
} from "@heroicons/react/24/outline";
import { Popover } from "../../ui/Popover";
import { Button } from "../../ui/Button";
import { DEFAULT_AVATAR_EMOJI } from "../../../lib/shared/playerIdentity";
import { PlayerAvatarEmoji } from "../account/PlayerAvatarEmoji";
import { EMOJI_OPTIONS } from "../account/playerIdentityStorage";
import { MatchAlertControl } from "../matches/alerts/MatchAlertControl";
import { getPlayerColorOption } from "../theme/playerColors";
import { getSystemAccountMenuItems } from "./systemAccountMenuModel";
import styles from "./SystemAccountMenu.module.css";

export function GuestFace({ emoji, className = "" }) {
  return (
    <span className={`${styles.guestAvatar} ${className}`} aria-hidden="true">
      <PlayerAvatarEmoji emoji={emoji || DEFAULT_AVATAR_EMOJI} />
    </span>
  );
}

export function SystemAccountMenu({
  identity,
  accountStatus,
  hasIdentity,
  signingOut = false,
  passwordless = false,
  matchAlertDisplay,
  matchAlertLoading = false,
  matchAlertError = "",
  onMatchAlertAction = () => {},
  open,
  defaultOpen = false,
  onOpenChange,
  onOpenAccount,
  onOpenGames = (username) => window.location.assign(`/u/${encodeURIComponent(username)}/games`),
  onOpenSignIn,
  onOpenSaveProfile,
  onSignOut,
}) {
  const guestIdentityId = useId();
  const [internalOpen, setInternalOpen] = useState(defaultOpen);
  const isControlled = open !== undefined;
  const isOpen = isControlled ? open : internalOpen;
  const setIsOpen = (nextOpen) => {
    if (!isControlled) setInternalOpen(nextOpen);
    onOpenChange?.(nextOpen);
  };
  const colorOption = getPlayerColorOption(identity.color || "gold");
  const displayName = identity.name || "Player";
  const displayEmoji = identity.emoji || EMOJI_OPTIONS[0];
  const guest = hasIdentity && accountStatus === "guest";
  const accountMenuItems = getSystemAccountMenuItems(accountStatus);
  const avatar = (
    <span
      className={`settlehex-ui-avatar settlehex-ui-avatar-header grid h-10 w-10 shrink-0 place-items-center rounded-pill bg-gradient-to-br ${colorOption.gradient} sm:h-11 sm:w-11`}
    >
      <PlayerAvatarEmoji emoji={displayEmoji} />
    </span>
  );

  const profileHref = `/u/${encodeURIComponent(displayName)}`;
  const profileRowClassName = "flex min-h-[2.75rem] min-w-0 items-center gap-ui-2 rounded-small px-ui-2 py-ui-1";
  const profileRow = (
    <>
      <span aria-hidden="true"
        className={`settlehex-ui-avatar grid h-8 w-8 shrink-0 place-items-center rounded-pill bg-gradient-to-br ${colorOption.gradient}`}
      >
        <PlayerAvatarEmoji emoji={displayEmoji} />
      </span>
      <span className="min-w-0 break-words type-action-small text-ink-primary">{displayName}</span>
    </>
  );

  const handleMenuItem = (action) => {
    setIsOpen(false);

    if (action === "games") {
      onOpenGames(displayName);
      return;
    }

    if (action === "account" && hasIdentity) {
      onOpenAccount();
      return;
    }

    if (action === "signOut") {
      void onSignOut();
    }
  };

  const alerts = (
    <MatchAlertControl display={matchAlertDisplay} loading={matchAlertLoading} error={matchAlertError}
      surface="menu" onAction={onMatchAlertAction} />
  );

  if (signingOut) {
    return <Button size="sm" variant="secondary" pending pendingLabel="Signing out…" />;
  }

  if (accountStatus !== "claimed" || !hasIdentity) {
    const showGuestAlerts = !passwordless && guest && matchAlertDisplay?.status &&
      !["unconfigured", "unsupported"].includes(matchAlertDisplay.status);
    return (
      <div className="flex min-w-0 items-center gap-ui-2">
        {showGuestAlerts && (
          <Popover open={isOpen} onOpenChange={setIsOpen} align="end"
            triggerAriaLabel="Match alerts"
            triggerClassName={`${styles.guestAlerts} settlehex-ui-button settlehex-ui-button-utility settlehex-ui-button-secondary grid h-11 w-11 shrink-0 place-items-center`}
            triggerContent={<BellIcon aria-hidden="true" className="h-5 w-5" />}
            className="w-64 p-ui-2">
            {alerts}
          </Popover>
        )}
        {guest ? (
          <div className={styles.guest}>
            <Popover
              variant="hint"
              sideOffset={6}
              triggerClassName={`${styles.guestIdentity} flex min-h-[2.75rem] min-w-0 cursor-pointer items-center gap-ui-1.5 rounded-pill`}
              triggerContent={
                <>
                  <GuestFace emoji={identity.emoji} className={displayName.length > 10 ? styles.longName : ""} />
                  <span id={guestIdentityId} className="truncate type-action-small">{displayName}</span>
                </>
              }
            >
              Create an account to choose your name and keep your games.
            </Popover>
            <Button size="sm" variant="utility" className={`${styles.signUp} shrink-0`}
              aria-describedby={guestIdentityId} onClick={onOpenSaveProfile}>
              {passwordless ? "Log in" : "Sign up"}
            </Button>
          </div>
        ) : (
          <Button size="sm" variant="utility" onClick={onOpenSignIn}>
            {!passwordless && <UserCircleIcon aria-hidden="true" className="h-5 w-5" />}
            {passwordless ? "Log in" : "Sign in"}
          </Button>
        )}
      </div>
    );
  }

  return (
    <Popover
      open={isOpen}
      onOpenChange={setIsOpen}
      align="end"
      sideOffset={8}
      triggerAriaLabel="Open account menu"
      triggerClassName={`${styles.accountTrigger} settlehex-ui-button settlehex-ui-button-secondary settlehex-ui-button-utility settlehex-ui-focus min-h-[2.75rem] max-w-[3rem] gap-ui-2 p-ui-1 text-left select-none sm:w-auto sm:max-w-[13rem] sm:pr-ui-3`}
      triggerContent={
        <>
          {avatar}
          <span className="hidden min-w-0 flex-1 sm:block">
            <span className="block max-w-[7.3rem] truncate type-action-small">
              {displayName}
            </span>
          </span>
          <ChevronDownIcon
            className="hidden h-4 w-4 shrink-0 text-ink-secondary sm:block"
            aria-hidden="true"
          />
        </>
      }
      className="w-64 p-ui-3"
    >
      <div className="mb-ui-2 border-b border-edge-subtle pb-ui-2">
        <Link
          href={profileHref}
          className={`${profileRowClassName} settlehex-ui-focus hover:bg-surface-inset`}
          onClick={() => setIsOpen(false)}
        >
          {profileRow}
        </Link>
      </div>
      <div className="grid gap-ui-0.5">
        {accountMenuItems.map((item) => {
          const Icon = item.icon;
          return (
            <button
              key={item.action}
              type="button"
              className="settlehex-ui-focus flex min-h-[2.75rem] items-center gap-ui-3 rounded-small px-ui-2 text-left hover:bg-surface-inset"
              onClick={() => handleMenuItem(item.action)}
            >
              <span className="grid h-6 w-6 shrink-0 place-items-center text-ink-secondary">
                <Icon className="h-4 w-4" aria-hidden="true" />
              </span>
              <span className="min-w-0 type-label text-ink-primary">
                {item.label}
              </span>
            </button>
          );
        })}
      </div>
      {alerts}
    </Popover>
  );
}
