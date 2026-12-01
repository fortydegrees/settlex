import { Button } from "../../../ui/Button";
import { getPlayerColorOption } from "../../theme/playerColors";
import "./MatchResultCard.css";

export function ResultAvatar({ row }) {
  const { gradient } = getPlayerColorOption(row.color);
  return (
    <span aria-hidden="true" className={`result-avatar bg-gradient-to-t ${gradient}`}>
      {row.emoji || "🤠"}
    </span>
  );
}

export function MatchResultPill({ result, onShow, onStats, buttonRef, replayStatus, onRetry }) {
  const winner = result.rows.find((row) => row.isWinner);
  return (
    <div className="result-pill" data-allow-interaction="true">
      {replayStatus === "error" && (
        <div className="result-replay-status type-caption" role="status">
          Replay couldn’t be loaded.{" "}
          <Button size="sm" variant="secondary" onClick={onRetry}>
            Retry replay
          </Button>
        </div>
      )}
      {replayStatus === "loading" && (
        <div className="result-replay-status type-caption" role="status">
          Preparing replay…
        </div>
      )}
      {winner && <ResultAvatar row={winner} />}
      <strong className="min-w-0 truncate type-action-small">{result.caption}</strong>
      <Button ref={buttonRef} size="sm" variant="secondary" onClick={onShow}>
        Show result
      </Button>
      <Button size="sm" onClick={onStats}>
        Match stats
      </Button>
    </div>
  );
}
