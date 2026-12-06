import React from "react";
import { Button } from "../../../ui/Button";
import { GlassPillButton } from "../../../ui/GlassPillButton";
import { Presence } from "../../../ui/Presence";
import "./MatchResultCard.css";

// After a match the top-right utility slot (Resign during play) holds one quiet
// glass Results action. The result card it opens owns Match stats and the way
// back to the lobby, so this slot never repeats them.
export function PostgameResultsButton({ onShow, buttonRef, replayStatus = null, onRetry }) {
  return (
    <div className="fixed right-3 top-3 z-40 sm:right-4 sm:top-4" data-allow-interaction="true">
      <GlassPillButton
        ref={buttonRef}
        onClick={onShow}
        className="settlehex-ui-game-utility"
        aria-label="Open game results"
        data-replay-results-trigger=""
        data-allow-interaction="true"
      >
        <span aria-hidden="true">🏆</span>
        <span>Results</span>
      </GlassPillButton>
      <Presence
        show={replayStatus === "loading" || replayStatus === "error"}
        className="result-replay-status type-caption"
        role="status"
      >
        {replayStatus === "error" ? (
          <>
            Replay couldn’t be loaded.{" "}
            <Button size="sm" variant="secondary" onClick={onRetry}>
              Retry replay
            </Button>
          </>
        ) : (
          <>
            <span aria-hidden="true" className="settlehex-ui-spinner" />
            Preparing replay…
          </>
        )}
      </Presence>
    </div>
  );
}
