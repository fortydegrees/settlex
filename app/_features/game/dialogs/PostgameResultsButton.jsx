import React from "react";
import { Button } from "../../../ui/Button";
import { GlassPillButton } from "../../../ui/GlassPillButton";
import { Presence } from "../../../ui/Presence";
import "./MatchResultCard.css";

export function PostgameResultsButton({
  onShow, onShowStats, onLobby, lobbyPending, buttonRef, statsButtonRef,
  hidden = false, replayStatus = null, onRetry,
}) {
  return (
    <div
      className="fixed right-3 top-3 z-40 sm:right-4 sm:top-4"
      data-allow-interaction="true"
      hidden={hidden}
    >
      <nav aria-label="Postgame actions" className="flex gap-ui-1.5" data-postgame-trigger="">
        <GlassPillButton
          ref={buttonRef}
          onClick={onShow}
          size="sm"
          className="settlehex-ui-game-utility"
          aria-label="Open game results"
          aria-haspopup="dialog"
        >
          <span aria-hidden="true">🏆</span>
          <span>Results</span>
        </GlassPillButton>
        {onShowStats && <GlassPillButton
          ref={statsButtonRef}
          onClick={onShowStats}
          size="sm"
          className="settlehex-ui-game-utility"
          aria-label="Open match stats"
          aria-haspopup="dialog"
        >
          Stats
        </GlassPillButton>}
        {onLobby && <GlassPillButton
          size="sm"
          className="settlehex-ui-game-utility"
          onClick={onLobby}
          pending={lobbyPending}
          pendingLabel="Returning…"
        >
          Lobbies
        </GlassPillButton>}
      </nav>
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
