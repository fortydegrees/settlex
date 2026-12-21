"use client";

import { useEffect, useRef, useState } from "react";
import { ResizeRegion } from "../../ui/ResizeRegion";
import { Button } from "../../ui/Button";
import { StatusBanner } from "../../ui/StatusBanner";
import { Dialog } from "../../ui/Dialog";
import { MatchSettlements } from "./MatchDeparture";
import { MatchAlertControl } from "../matches/alerts/MatchAlertControl";
import {
  getMatchmakingRescueStage,
  getSearchCancelPresentation,
} from "../matches/matchmaking/matchmakingRescue.js";

export function SearchingModal({
  playerColor,
  searchState,
  searchElapsedSeconds,
  matchAlertDisplay,
  matchAlertLoading = false,
  matchAlertError = "",
  isSearchCancelPending = false,
  onMatchAlertAction,
  onCancel
}) {
  const cancelRef = useRef(null);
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
  const lastSearchRef = useRef(null);
  if (searchState) lastSearchRef.current = { searchState, searchElapsedSeconds };
  const shownSearch = lastSearchRef.current?.searchState;
  const shownSeconds = lastSearchRef.current?.searchElapsedSeconds ?? 0;

  useEffect(() => {
    if (searchState?.startedAt != null) setRescueExpanded(true);
  }, [searchState?.startedAt]);

  const mins = Math.floor(shownSeconds / 60);
  const secs = shownSeconds % 60;
  const timeStr =
    mins > 0
      ? `${mins}:${String(secs).padStart(2, "0")}`
      : `0:${String(secs).padStart(2, "0")}`;
  const isMatchFound = shownSearch?.phase === "matchFound";
  const cancelPresentation = getSearchCancelPresentation({
    isMatchFound,
    isSearchCancelPending,
  });
  const rescueStage = getMatchmakingRescueStage(shownSeconds);
  const showRescue =
    Boolean(shownSearch) &&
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
            <span className="mb-ui-3">
              <MatchSettlements colors={{ player: playerColor }} waiting={!isMatchFound} />
            </span>
            {title}
          </>
        }
        description={subtitle}
        bodyClassName="mt-ui-4"
      >
        <ResizeRegion>
          {showRescue ? (
            <div className="mb-ui-2 grid gap-ui-3">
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
                onClick={() => {
                  cancelRef.current?.focus({ preventScroll: true });
                  setRescueExpanded(false);
                }}
              >
                Keep waiting
              </Button>
            </div>
          ) : null}
          <Button
            ref={cancelRef}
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
        </ResizeRegion>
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
