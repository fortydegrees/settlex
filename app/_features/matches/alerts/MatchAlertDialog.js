"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { ProfileAvatar } from "../../profile/ProfileParts";
import { getPlayerNameHex } from "../../theme/playerColors";
import { Button } from "../../../ui/Button";
import { Dialog } from "../../../ui/Dialog";
import { joinAlertMatch } from "./matchAlertJoin.js";

const initialDialogState = (alert) => {
  if (alert?.status === "open") return "confirm";
  if (alert?.status === "stale") return "stale";
  if (alert?.status === "error") return "error";
  return "checking";
};

export function getMatchAlertDialogCopy({ state, alert, currentGame }) {
  const seekerName = alert?.seekerName || "Someone";
  if (state === "confirm" || state === "joining") {
    return {
      title: `${seekerName} is looking for a duel`,
      avatar: alert?.status === "open" ? alert.seekerAvatar : null,
      description:
        currentGame?.opponentType === "bot"
          ? "Leave your bot game to join?"
          : null,
    };
  }
  if (state === "accountRequired") {
    return { title: "Play ranked 1v1", description: "Log in to play ranked." };
  }
  if (state === "stale") {
    return {
      title: "That table has already filled",
      description: "Match alerts are still on.",
    };
  }
  if (state === "error") {
    return {
      title: "We couldn’t join that table",
    };
  }
  return {
    title: "Checking that table…",
  };
}

export function MatchAlertDialog({
  alert,
  currentGame,
  onClose,
  onJoiningChange = () => {},
}) {
  const router = useRouter();
  const [state, setState] = useState(() => initialDialogState(alert));
  const joiningRef = useRef(false);

  useEffect(() => {
    if (!alert || joiningRef.current) return;
    joiningRef.current = false;
    setState(initialDialogState(alert));
  }, [alert]);

  const isJoining = state === "joining";

  const close = () => {
    if (isJoining) return;
    onClose();
  };

  const handleJoin = async () => {
    if (!alert || joiningRef.current) return;
    joiningRef.current = true;
    onJoiningChange(true);
    setState("joining");

    try {
      const result = await joinAlertMatch({
        matchID: alert.matchID,
        currentGame,
      });
      if (result.status === "stale" || result.status === "accountRequired") {
        setState(result.status);
        return;
      }
      if (result.status !== "joined") {
        setState("error");
        return;
      }
      onClose();
      router.push(`/g/${result.matchID}`);
    } catch {
      setState("error");
    } finally {
      joiningRef.current = false;
      onJoiningChange(false);
    }
  };

  const keepLooking = () => {
    onClose();
    window.location.assign("/?playOnline=1");
  };

  return <MatchAlertPrompt alert={alert} currentGame={currentGame} state={state}
    close={close} handleJoin={handleJoin} keepLooking={keepLooking} />;
}

export function MatchAlertPrompt({ alert, currentGame, state, close, handleJoin, keepLooking }) {
  const isJoining = state === "joining";
  // Retain public display copy during exit, never a stale actionable alert.
  const displayCopy = useRef(null);
  if (alert) displayCopy.current = getMatchAlertDialogCopy({ state, alert, currentGame });
  const { title, description, avatar } = displayCopy.current ?? getMatchAlertDialogCopy({ state, alert, currentGame });

  const actions =
    state === "confirm" || state === "joining" ? (
      <>
        <Button variant="secondary" onClick={close} disabled={isJoining}>
          Not now
        </Button>
        <Button pending={isJoining} pendingLabel="Joining…" onClick={handleJoin} disabled={isJoining}>
          Join duel
        </Button>
      </>
    ) : state === "stale" || state === "error" || state === "accountRequired" ? (
      <>
        <Button variant="secondary" onClick={close}>
          Not now
        </Button>
        <Button onClick={keepLooking}>{state === "accountRequired" ? "Log in" : "Keep looking"}</Button>
      </>
    ) : (
      <Button variant="secondary" onClick={close}>
        Not now
      </Button>
    );

  return (
    <Dialog
      open={Boolean(alert)}
      onOpenChange={(nextOpen) => {
        if (!nextOpen) close();
      }}
      maxWidthClassName="max-w-sm"
      title={avatar?.emoji && getPlayerNameHex(avatar.color) ? (
        <>
          <span className="mb-ui-3 flex justify-center" aria-hidden="true">
            <ProfileAvatar {...avatar} size="header" />
          </span>
          <span className="mx-auto block max-w-[14rem] text-balance">{title}</span>
        </>
      ) : title}
      description={description}
      actions={actions}
    />
  );
}
