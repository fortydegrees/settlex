"use client";

import { useLayoutEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { PencilIcon } from "@heroicons/react/20/solid";
import { resolveLobbyPreset } from "../../../../lib/shared/lobbySettings";
import { presentLobby } from "../../../../lib/shared/lobbyState";
import { EmojiBrowser } from "../../../_features/account/AvatarEmojiPicker";
import groups from "../../../_features/account/emojiData.json";
import { getUsernameProblem, USERNAME_MAX_LENGTH } from "../../../_features/account/ProfileFields";
import { savedIdentity } from "../../../_features/dev/storybook/accountFixtures";
import { LobbyRoom } from "../../../_features/matches/lobby/LobbyRoom";
import { describeLobbyHeadline } from "../../../_features/matches/lobby/lobbyPresentation";
import { ProfileAvatar } from "../../../_features/profile/ProfileParts";
import { Button } from "../../../ui/Button";
import { Dialog } from "../../../ui/Dialog";
import { Input } from "../../../ui/Input";
import { ResizeRegion } from "../../../ui/ResizeRegion";

const guestColor = "royal";

// Leave the keyboard closed for someone who just wants to tap Join.
function canPreselectName(source) {
  return source !== "touch" && source !== "pen" && window.matchMedia("(pointer: fine)").matches;
}

function GuestJoinDialog({ open, onOpenChange, onDismiss, lobby, initial, onJoin }) {
  const [name, setName] = useState(initial.name);
  const [emoji, setEmoji] = useState(initial.emoji);
  const [browsing, setBrowsing] = useState(false);
  const [problem, setProblem] = useState("");
  const input = useRef(null);
  const join = useRef(null);
  const avatar = useRef(null);
  const returning = useRef(false);

  useLayoutEffect(() => {
    if (browsing || !returning.current) return;
    returning.current = false;
    avatar.current?.focus();
  }, [browsing]);

  function back() {
    returning.current = true;
    setBrowsing(false);
  }

  function submit(event) {
    event.preventDefault();
    const nickname = name.trim() || initial.name;
    const duplicate = lobby.seats.some((seat) => seat.name.toLowerCase() === nickname.toLowerCase());
    const invalidName = nickname === initial.name ? "" : getUsernameProblem(nickname);
    const error = duplicate ? "That name is in use here." : invalidName;
    if (error) {
      setProblem(error);
      input.current?.focus();
      return;
    }
    onJoin({ name: nickname, emoji, color: guestColor });
  }

  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      onOpenChangeComplete={(visible) => {
        if (visible) return;
        setBrowsing(false);
        if (!lobby.viewer.seated) onDismiss?.();
      }}
      initialFocus={(source) => name === initial.name && canPreselectName(source) ? input.current : join.current}
      showClose
      title={browsing ? "Choose an emoji" : describeLobbyHeadline(lobby).title}
      titleClassName="type-section min-[360px]:type-title break-words text-ink-primary"
      maxWidthClassName="max-w-sm"
    >
      <ResizeRegion>
        {browsing ? (
          <EmojiBrowser groups={groups} value={emoji} onBack={back}
            onPick={(next) => { setEmoji(next); back(); }} />
        ) : (
          <form className="grid gap-ui-5" onSubmit={submit}>
            <div className="flex items-center gap-ui-3">
              <button type="button" ref={avatar} aria-label="Change avatar" title="Change avatar"
                className="settlehex-ui-focus group relative shrink-0 cursor-pointer rounded-pill"
                onClick={() => setBrowsing(true)}>
                <ProfileAvatar emoji={emoji} color={guestColor} size="header" />
                <span className="absolute -bottom-ui-0.5 -right-ui-0.5 grid h-5 w-5 place-items-center rounded-pill bg-surface-solid text-ink-secondary shadow-sm group-hover:text-ink-link">
                  <PencilIcon aria-hidden="true" className="h-3 w-3" />
                </span>
              </button>
              <Input
                ref={input}
                className="min-w-0 flex-1"
                aria-label="Guest name"
                aria-invalid={problem ? true : undefined}
                aria-describedby={problem ? "name-problem" : undefined}
                value={name}
                placeholder={initial.name}
                maxLength={USERNAME_MAX_LENGTH}
                autoComplete="nickname"
                autoCapitalize="off"
                spellCheck={false}
                onFocus={(event) => { if (name === initial.name) event.target.select(); }}
                onChange={(event) => { setName(event.target.value); setProblem(""); }}
              />
            </div>
            {problem && <p role="alert" id="name-problem" className="type-body-small text-ink-danger">{problem}</p>}
            <Button ref={join} type="submit" size="lg">Join lobby</Button>
          </form>
        )}
      </ResizeRegion>
    </Dialog>
  );
}

// Use the real room presentation, but keep every seat change in this preview.
const now = new Date("2026-12-15T12:00:00Z");
const host = { ...savedIdentity, accountId: "host", joinedAt: now, seenAt: now };

export function GuestInvitePreview({ initial, onCompare }) {
  const router = useRouter();
  const [open, setOpen] = useState(true);
  const [guest, setGuest] = useState(null);
  const lobby = presentLobby({
    id: "guest-preview",
    visibility: "private",
    status: "open",
    hostAccountId: host.accountId,
    seatCount: 2,
    settings: resolveLobbyPreset("duel"),
    seats: guest ? [host, guest] : [host],
  }, { viewerAccountId: guest?.accountId, now });

  return (
    <>
      <LobbyRoom
        lobby={lobby}
        onJoin={() => setOpen(true)}
        onBack={() => router.push("/lobbies")}
        onLeave={onCompare ?? (() => setGuest(null))}
        onUpdateSeat={(patch) => setGuest((seat) => ({ ...seat, ...patch }))}
      />
      <GuestJoinDialog
        open={open}
        onOpenChange={setOpen}
        lobby={lobby}
        initial={initial}
        onDismiss={onCompare}
        onJoin={(identity) => {
          setGuest({ ...identity, accountId: "guest", joinedAt: now, seenAt: now });
          setOpen(false);
        }}
      />
    </>
  );
}
