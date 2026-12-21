import React from "react";
import { ArrowRightStartOnRectangleIcon, ChartBarIcon, TrophyIcon } from "@heroicons/react/24/outline";
import { Button } from "../../../ui/Button";
import { Tooltip, TooltipProvider } from "../../../ui/Tooltip";
import { Presence } from "../../../ui/Presence";
import { REPLAY_RAIL_WIDTH_CLASS_NAME } from "../../replay/components/replayPanelLayout";
import "../../replay/components/ReplayPanel.css";
import "./MatchResultCard.css";

export function PostgameResultsButton({
  onShow, buttonRef, onStats, replayStatus = null, onRetry, onExit,
  liveFinish = false,
}) {
  const actionClass = "settlehex-ui-game-utility h-11 grow !px-ui-3 sm:h-12 min-[1200px]:!px-ui-2";
  const width = onStats && onExit ? REPLAY_RAIL_WIDTH_CLASS_NAME : "";
  return (
    <div role="group" aria-label="Postgame actions" data-allow-interaction="true"
      data-live-finish={liveFinish || undefined}
      className={`fixed right-3 top-3 z-40 flex items-center gap-ui-1.5 sm:right-4 sm:top-4 sm:gap-ui-2 ${width}`}>
      <Button ref={buttonRef} variant="utility" size="sm" className={actionClass} onClick={onShow}
        aria-label="Open game results" aria-haspopup="dialog" data-replay-results-trigger="">
        <TrophyIcon className="h-5 w-5" strokeWidth={2} aria-hidden="true" />
        Results
      </Button>
      {onStats && (
        <Button variant="utility" size="sm" className={actionClass} onClick={onStats}
          aria-label="Open match stats" aria-haspopup="dialog" data-replay-results-trigger="">
          <ChartBarIcon className="h-5 w-5" strokeWidth={2} aria-hidden="true" />
          Stats
        </Button>
      )}
      {onExit && (
        <TooltipProvider>
          <Tooltip label="Back home" side="bottom">
            <Button variant="utility" size="sm" className={actionClass} onClick={onExit}
              data-replay-results-trigger="">
              <ArrowRightStartOnRectangleIcon className="h-5 w-5" strokeWidth={2} aria-hidden="true" />
              Exit
            </Button>
          </Tooltip>
        </TooltipProvider>
      )}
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
