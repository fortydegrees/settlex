"use client";

import { useEffect, useRef, useState } from "react";
import { Button } from "../../ui/Button";
import { StatusBanner } from "../../ui/StatusBanner";
import { Dialog } from "../../ui/Dialog";
import { MatchAlertControl } from "../matches/alerts/MatchAlertControl";
import {
  getMatchmakingRescueStage,
  getSearchCancelPresentation,
} from "../matches/matchmaking/matchmakingRescue.js";

export function SearchingModal({
  searchState,
  searchElapsedSeconds,
  matchAlertDisplay,
  matchAlertLoading = false,
  matchAlertError = "",
  isSearchCancelPending = false,
  onMatchAlertAction,
  onCancel
}) {
  const [rescueExpanded, setRescueExpanded] = useState(true);
  const [slowCancel, setSlowCancel] = useState(false);
  useEffect(() => {
    if (!isSearchCancelPending) {
      setSlowCancel(false);
      return;
    }
    const timer = setTimeout(() => setSlowCancel(true), 800);
    return () => clearTimeout(timer);
  }, [isSearchCancelPending]);
  // The shared Dialog plays its close; keep the last search on screen for it.
  const lastSearchRef = useRef(searchState);
  if (searchState) lastSearchRef.current = searchState;
  const shownSearch = searchState ?? lastSearchRef.current;

  useEffect(() => {
    setRescueExpanded(true);
  }, [searchState?.startedAt]);

  const mins = Math.floor(searchElapsedSeconds / 60);
  const secs = searchElapsedSeconds % 60;
  const timeStr =
    mins > 0
      ? `${mins}:${String(secs).padStart(2, "0")}`
      : `0:${String(secs).padStart(2, "0")}`;
  const isMatchFound = shownSearch?.phase === "matchFound";
  const cancelPresentation = getSearchCancelPresentation({
    isMatchFound,
    isSearchCancelPending,
  });
  const rescueStage = getMatchmakingRescueStage(searchElapsedSeconds);
  const showRescue =
    Boolean(searchState) &&
    !isMatchFound &&
    rescueStage !== "waiting" &&
    rescueExpanded;
  const title = isMatchFound ? "Match found" : "Finding a table";
  const subtitle = isMatchFound ? "Loading board…" : `1v1 · ${timeStr}`;

  const retryCancel = searchState?.phase === "cancelUnconfirmed";
  const showCancellation = isSearchCancelPending || retryCancel;
  return (
    <>
      <Dialog
        open={Boolean(searchState) && !showCancellation}
        dismissible={false}
        maxWidthClassName="max-w-sm"
        className="text-center"
        titleClassName="flex flex-col items-center type-title text-ink-primary"
        title={
          <>
            <span
              aria-hidden="true"
              className="mb-ui-3 grid h-14 w-14 place-items-center rounded-control bg-surface-positive type-action text-ink-positive"
            >
              Sx
            </span>
            {title}
          </>
        }
        description={subtitle}
        bodyClassName="mt-ui-4"
      >
        {showRescue ? (
          <div className="mb-ui-2 grid gap-ui-3">
            <p className="text-left type-body-small text-ink-secondary">
              SettleHex is still in beta, so it can take a little while to find
              another player. You can keep your place here, or turn on Match
              alerts and come back when someone is looking.
            </p>
            <MatchAlertControl
              display={matchAlertDisplay}
              loading={matchAlertLoading}
              error={matchAlertError}
              onAction={onMatchAlertAction}
            />
            <Button
              variant="primary"
              size="md"
              className="w-full"
              onClick={() => setRescueExpanded(false)}
            >
              Keep waiting
            </Button>
          </div>
        ) : null}
        <Button
          variant="secondary"
          size="md"
          className="w-full"
          disabled={cancelPresentation.disabled || !searchState}
          pending={cancelPresentation.pending}
          pendingLabel={cancelPresentation.pending ? cancelPresentation.label : null}
          onClick={() => void onCancel()}
        >
          Cancel
        </Button>
      </Dialog>
      <StatusBanner overlay show={retryCancel || (isSearchCancelPending && slowCancel)} variant={isSearchCancelPending ? "neutral" : "danger"}
        title={<span role={isSearchCancelPending ? "status" : "alert"}>
          {isSearchCancelPending ? "Cancelling search…" : searchState?.cancelMessage}
        </span>}
        actions={retryCancel && !isSearchCancelPending ? (
          <Button size="sm" variant="secondary" onClick={onCancel}>Retry cancellation</Button>
        ) : null}
      />
    </>
  );
}
