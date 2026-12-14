"use client";

import { CpuChipIcon, LinkIcon, UserGroupIcon } from "@heroicons/react/24/outline";
import React, { useState } from "react";
import { HeavyButton } from "../../ui/HeavyButton";
import { MetaDisclosure } from "../../ui/MetaDisclosure";
import { SiteHeader } from "../../ui/PageFrame";
import { StatusSlot } from "../../ui/StatusSlot";
import { usePressSound } from "../../ui/pressSounds";
import { publicReleaseInfo } from "./releaseInfo";
import skyTextStyles from "./HomeSkyText.module.css";
import { SystemAccountMenu } from "./SystemAccountMenu";
import modeStyles from "./HomeModeButton.module.css";

const HOME_RELEASE_PANEL_HIGHLIGHT_COUNT = 3;

export const buildSystemActions = ({ botEnabled = false } = {}) => [
  {
    id: "queue",
    label: "Ranked 1v1",
    icon: UserGroupIcon,
    hint: "Sign in to find a match",
    variant: "primary",
  },
  ...(botEnabled ? [{
    id: "bot-v2",
    label: "Play vs Bot",
    icon: CpuChipIcon,
    hint: "Start now as a guest",
    variant: "accent",
  }] : []),
  {
    id: "friend",
    label: "Play a Friend",
    icon: LinkIcon,
    hint: "Share a private link",
    variant: "secondary",
  },
];

export const SYSTEM_ACTIONS = buildSystemActions({
  botEnabled:
    process.env.NEXT_PUBLIC_SETTLEHEX_SETTLEGRAPH_V2 === "1",
});

function HomeMetaChrome({
  releaseInfo = publicReleaseInfo,
  open,
  onOpenChange,
}) {
  const [uncontrolledOpen, setUncontrolledOpen] = useState(false);
  const releaseOpen = open ?? uncontrolledOpen;
  const handleOpenChange = onOpenChange ?? setUncontrolledOpen;
  const releaseHighlights = releaseInfo.highlights.slice(
    0,
    HOME_RELEASE_PANEL_HIGHLIGHT_COUNT
  );

  return (
    <aside className="pointer-events-auto absolute bottom-6 left-6 z-30 hidden min-[1100px]:block">
      <MetaDisclosure
        open={releaseOpen}
        onOpenChange={handleOpenChange}
        label={releaseInfo.releaseLabel}
        ariaLabel={`Show release notes for ${releaseInfo.releaseLabel}`}
        align="start"
        sideOffset={10}
        triggerClassName={`select-none px-ui-0 py-ui-2 ${skyTextStyles.release}`}
        panelClassName="!w-[min(22rem,calc(100vw-1.5rem))]"
      >
        <div className="type-caption text-ink-secondary">
          Latest update
        </div>
        <h2 className="mt-ui-1 type-section text-ink-primary">
          {releaseInfo.releaseLabel} · {releaseInfo.title}
        </h2>
        <ul className="mt-ui-3 space-y-ui-2 type-body-small text-ink-secondary">
          {releaseHighlights.map((highlight) => (
            <li key={highlight} className="flex gap-ui-2">
              <span
                aria-hidden="true"
                className="settlehex-ui-metadata-dot settlehex-ui-metadata-dot-positive mt-ui-1.5 h-1.5 w-1.5 shrink-0"
              />
              <span>{highlight}</span>
            </li>
          ))}
        </ul>
        <div className="mt-ui-3 border-t border-edge-subtle pt-ui-3 type-code-caption text-ink-secondary">
          Build {releaseInfo.buildShaShort}
        </div>
      </MetaDisclosure>
    </aside>
  );
}

function SystemActionButton({ action, disabled, isActive, onSelectMode, showHint }) {
  const Icon = action.icon;
  const hintId = React.useId();
  const hint = showHint && !isActive && action.hint;
  const label = isActive && action.id.startsWith("bot") ? "Starting…" : action.label;
  const pressSound = usePressSound("hi75-soft", { enabled: !disabled });

  return (
    <HeavyButton
      className={modeStyles.button}
      faceClassName={`settlehex-ui-button settlehex-ui-button-${action.variant} ${modeStyles.face}`}
      disabled={disabled}
      aria-label={label}
      aria-describedby={hint ? hintId : undefined}
      aria-busy={isActive || undefined}
      data-active={isActive ? "true" : undefined}
      onClick={() => onSelectMode(action.id)}
      {...pressSound}
    >
      <span className={modeStyles.content}>
        <span className={modeStyles.icon}>
          {isActive ? (
            <span aria-hidden="true" className="settlehex-ui-spinner" />
          ) : Icon ? (
            <Icon className={modeStyles.symbol} aria-hidden="true" />
          ) : (
            action.tileLabel
          )}
        </span>
        <span className="min-w-0 text-left">
          <span className={modeStyles.label}>{label}</span>
          {hint ? <span id={hintId} className="mt-ui-1 block type-caption">{hint}</span> : null}
        </span>
      </span>
    </HeavyButton>
  );
}

export function HomeGameModeDock({
  isBusy,
  activeActionId,
  onSelectMode,
  actions = SYSTEM_ACTIONS,
  showHints = false,
}) {
  return (
    <section aria-label="Choose a game mode" className={`pointer-events-auto absolute inset-x-4 bottom-[max(1rem,env(safe-area-inset-bottom))] z-30 mx-auto grid grid-cols-1 gap-ui-2.5 select-none max-[639px]:max-w-[23.5rem] sm:bottom-6 lg:gap-ui-3 ${actions.length === 2 ? "max-w-[35.5rem] sm:grid-cols-2" : "max-w-[53.75rem] sm:grid-cols-3"} ${modeStyles.dock}`}>
      {actions.map((action) => (
        <SystemActionButton
          key={action.id}
          action={action}
          showHint={showHints}
          disabled={isBusy}
          isActive={activeActionId === action.id}
          onSelectMode={onSelectMode}
        />
      ))}
    </section>
  );
}

// The homepage's chrome around the demo board: the shared site header (the
// same wordmark, nav and account control as every site page) with a status
// slot under it for banners, the release notes and the game-mode dock.
// `account` is the wired control (SiteAccountMenu); without it, the account
// props below drive a SystemAccountMenu (stories).
export function HomeTitleChrome({
  account = null,
  identity,
  accountStatus,
  hasIdentity,
  matchAlertDisplay,
  matchAlertLoading = false,
  matchAlertError = "",
  onMatchAlertAction = () => {},
  onOpenAccount,
  onOpenSignIn,
  onOpenSaveProfile,
  onSignOut,
  accountMenuOpen,
  accountMenuDefaultOpen,
  onAccountMenuOpenChange,
  isBusy = false,
  activeActionId = null,
  onSelectMode,
  releaseInfo = publicReleaseInfo,
  releaseOpen,
  onReleaseOpenChange,
  systemActions = SYSTEM_ACTIONS,
}) {
  const accountControl = account ?? (
    <SystemAccountMenu
      identity={identity}
      accountStatus={accountStatus}
      hasIdentity={hasIdentity}
      matchAlertDisplay={matchAlertDisplay}
      matchAlertLoading={matchAlertLoading}
      matchAlertError={matchAlertError}
      onMatchAlertAction={onMatchAlertAction}
      onOpenAccount={onOpenAccount}
      onOpenSignIn={onOpenSignIn}
      onOpenSaveProfile={onOpenSaveProfile}
      onSignOut={onSignOut}
      open={accountMenuOpen}
      defaultOpen={accountMenuDefaultOpen}
      onOpenChange={onAccountMenuOpenChange}
    />
  );
  return (
    <>
      <h1 className="sr-only">SettleHex: 1v1 Settlers of Catan</h1>
      <div className="absolute inset-x-0 top-0 z-30">
        <SiteHeader currentPath="/" account={accountControl} />
        <StatusSlot className="mx-auto w-full min-w-0 px-ui-3 sm:px-ui-6" />
      </div>
      <HomeMetaChrome
        releaseInfo={releaseInfo}
        open={releaseOpen}
        onOpenChange={onReleaseOpenChange}
      />
      <HomeGameModeDock
        isBusy={isBusy}
        activeActionId={activeActionId}
        onSelectMode={onSelectMode}
        actions={systemActions}
        showHints={accountStatus !== "claimed"}
      />
    </>
  );
}
