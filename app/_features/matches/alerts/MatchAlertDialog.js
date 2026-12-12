"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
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
      description:
        currentGame?.opponentType === "bot"
          ? `Leave your bot game and join ${seekerName}?`
          : null,
    };
  }
  if (state === "accountRequired") {
    return { title: "Play ranked 1v1", description: "Sign in or sign up to play ranked." };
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

  // Retain public display copy during exit, never a stale actionable alert.
  const displayCopy = useRef(null);
  if (alert) displayCopy.current = getMatchAlertDialogCopy({ state, alert, currentGame });
  const { title, description } = displayCopy.current ?? getMatchAlertDialogCopy({ state, alert, currentGame });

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
        <Button onClick={keepLooking}>{state === "accountRequired" ? "Sign in or sign up" : "Keep looking"}</Button>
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
      title={title}
      description={description}
      actions={actions}
    />
  );
}
