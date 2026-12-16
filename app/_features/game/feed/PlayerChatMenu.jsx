"use client";

import React, { createContext, useContext, useLayoutEffect, useMemo, useState } from "react";
import { ArrowUpRightIcon, SpeakerWaveIcon, SpeakerXMarkIcon, UserCircleIcon } from "@heroicons/react/20/solid";
import { Popover } from "../../../ui/Popover";
import { PlayerAvatarEmoji } from "../../account/PlayerAvatarEmoji";
import { profileHref } from "../../profile/profileFormat";
import { getPlayerColorOption } from "../../theme/playerColors";
import { AvatarReactions } from "../reactions/AvatarReactions";
import { FeedTokenRow } from "./FeedTokenRow";

export const ChatMuteContext = createContext(null);
const none = new Set();

// This tab's viewer only. A refresh keeps the choice, a new match starts clean.
export function useChatMutes(scope) {
  const key = scope && `settlehex:chat-muted:${scope}`;
  const [selection, setSelection] = useState(null);
  const muted = selection && selection.key === key ? selection.muted : none;

  useLayoutEffect(() => {
    if (!key) return;
    try {
      const saved = JSON.parse(window.sessionStorage.getItem(key));
      if (Array.isArray(saved)) setSelection({ key, muted: new Set(saved) });
    } catch { /* Storage is optional. */ }
  }, [key]);

  return useMemo(() => key ? {
    muted,
    toggle(id) {
      const next = new Set(muted);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      setSelection({ key, muted: next });
      try {
        if (next.size) window.sessionStorage.setItem(key, JSON.stringify([...next]));
        else window.sessionStorage.removeItem(key);
      } catch { /* Keep the in-memory selection. */ }
    },
  } : null, [key, muted]);
}

const actionBase = "settlehex-ui-focus settlehex-ui-motion-feedback min-h-[2.75rem] items-center rounded-control text-left type-action-small hover:bg-surface-inset";
export const playerActionClassName = `${actionBase} grid grid-cols-[2.75rem_1fr] gap-ui-3 px-ui-2`;
const compactAction = `${actionBase} flex gap-ui-2.5 whitespace-nowrap px-ui-3 text-ink-primary`;

function hasPlayerProfile(player, chatKey) {
  return player.name && player.name !== `Player ${chatKey ?? player.id}`;
}

export function PlayerMenu({ player, chatKey, triggerClassName, triggerContent, sideOffset = 4, showHeader = false, children }) {
  const [open, setOpen] = useState(false);
  const close = () => setOpen(false);
  const chat = useContext(ChatMuteContext);
  const canMute = Boolean(chat && chatKey);
  const muted = canMute && chat.muted.has(chatKey);
  const Icon = muted ? SpeakerWaveIcon : SpeakerXMarkIcon;
  const hasProfile = hasPlayerProfile(player, chatKey);
  if (!hasProfile && !canMute && !children) return null;
  const profileHeader = showHeader && hasProfile;
  return (
    <Popover open={open} onOpenChange={setOpen} sideOffset={sideOffset} align="start"
      className={`${showHeader ? "!w-56" : "settlehex-ui-quick-menu min-w-[10rem]"} !rounded-panel !p-ui-1.5`}
      triggerAriaLabel={`Player options for ${player.name}${muted ? ", muted" : ""}`}
      triggerClassName={triggerClassName} triggerContent={triggerContent}>
      <div data-player-chat="" className="grid">
        {hasProfile && (
          <a href={profileHref(player.name)} target="_blank" rel="noopener noreferrer" onClick={close}
            aria-label={`View profile for ${player.name} (opens in a new tab)`}
            className={showHeader ? `${actionBase} flex min-w-0 gap-ui-3 px-ui-2 py-ui-2.5` : compactAction}>
            {showHeader ? (
              <>
                <span aria-hidden="true" className={`settlehex-ui-avatar-profile grid h-11 w-11 shrink-0 place-items-center rounded-pill bg-gradient-to-t ${getPlayerColorOption(player.color).gradient}`}>
                  <PlayerAvatarEmoji emoji={player.emoji || player.name.slice(0, 1)} />
                </span>
                <span className="grid min-w-0 gap-ui-0.5">
                  <span className="truncate type-action text-ink-primary" title={player.name}>{player.name}</span>
                  <span className="flex items-center gap-ui-1 text-ink-link">
                    View profile <ArrowUpRightIcon aria-hidden="true" className="h-3.5 w-3.5" />
                  </span>
                </span>
              </>
            ) : (
              <>
                <UserCircleIcon className="h-5 w-5 shrink-0 text-ink-secondary" aria-hidden="true" />
                View profile
              </>
            )}
          </a>
        )}
        {profileHeader && (canMute || children) && <div className="mx-ui-2 my-ui-1 h-px bg-edge-subtle" />}
        {canMute && (
          <button type="button" className={showHeader ? `${playerActionClassName} text-ink-primary` : compactAction}
            onClick={() => { close(); chat.toggle(chatKey); }}>
            <Icon className="h-5 w-5 shrink-0 justify-self-center text-ink-secondary" aria-hidden="true" />
            {muted ? "Unmute player" : "Mute player"}
          </button>
        )}
        {children && children(close)}
      </div>
    </Popover>
  );
}

export const PlayerChatMenu = React.memo(function PlayerChatMenu({ chatKey, player, showHeader }) {
  const chat = useContext(ChatMuteContext);
  const identity = <FeedTokenRow token={{ ...player, kind: "player" }} />;
  if (!chat || !chatKey) return identity;
  return (
    <PlayerMenu player={player} chatKey={chatKey} showHeader={showHeader}
      triggerClassName="player-chat-trigger settlehex-ui-motion-feedback max-w-full rounded-small align-baseline hover:bg-surface-hover aria-expanded:bg-surface-hover"
      triggerContent={identity}
    />
  );
});

// Only opponents receive a chat key. The local portrait can send reactions.
export function PlayerAvatarMenu({ player, chatKey }) {
  const chat = useContext(ChatMuteContext);
  if (!chat) return null;
  const muted = chat.muted.has(chatKey);
  const menu = chatKey != null || hasPlayerProfile(player, chatKey) ? (
    <PlayerMenu player={player} chatKey={chatKey} sideOffset={22}
      triggerClassName="player-chat-trigger settlehex-ui-choice absolute inset-0 rounded-control"
      triggerContent={muted && (
        <span aria-hidden="true" className="pointer-events-none absolute -bottom-ui-1 -left-ui-1 grid h-7 w-7 place-items-center rounded-pill bg-surface-selected text-ink-secondary shadow-sm">
          <SpeakerXMarkIcon className="h-4 w-4" />
        </span>
      )}
    />
  ) : null;
  return <AvatarReactions chatKey={chatKey} muted={muted} name={player.name}>{menu}</AvatarReactions>;
}
