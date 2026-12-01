import React, { useMemo } from "react";
import { copyGameLogSelection, getGameLogCopyTokens } from "./gameLogCopy";
import { buildGameLogRows } from "./gameLogRows";
import { FeedPanel } from "./FeedPanel";
import { FeedTokenRow } from "./FeedTokenRow";
import { SelectableRow } from "../../../ui/SelectableRow";

const GameLogPanelComponent = ({
  entries = [],
  playerMap = {},
  boardTiles,
  phase,
  currentPlayerId,
  currentTurn,
  themeId,
  activeEntryKey = null,
  onEntrySelect,
  arrivalMode = onEntrySelect || activeEntryKey != null ? "quiet" : "live",
  headerClassName = "settlehex-ui-feed-header px-ui-4 py-ui-2 type-action-small text-ink-secondary",
  rootClassName = "fixed left-ui-4 bottom-ui-4 w-72 md:w-80 xl:w-96 z-30 pointer-events-auto",
  panelClassName = "settlehex-ui-hud flex h-[20vh] xl:h-[24vh] flex-col select-text overflow-hidden",
}) => {
  const formattedEntries = useMemo(
    () => buildGameLogRows(entries, playerMap, { tiles: boardTiles, phase,
      currentPlayerId: arrivalMode === "live" ? currentPlayerId : null, currentTurn }).map((row) => ({
      ...row,
      copyTokens: row.tokens ? getGameLogCopyTokens(row.tokens) : [],
      isActive: !row.isDivider && activeEntryKey != null && String(activeEntryKey) === row.key,
    })),
    [entries, playerMap, boardTiles, phase, currentPlayerId, currentTurn, arrivalMode, activeEntryKey]
  );

  return (
    <FeedPanel
      title="Game Log"
      onCopy={copyGameLogSelection}
      rows={formattedEntries}
      arrivalMode={arrivalMode}
      activeRowKey={activeEntryKey}
      rootClassName={rootClassName}
      panelClassName={panelClassName}
      headerClassName={headerClassName}
      autoScrollIdleMs={12000}
      trackPanelInteraction
      contentWrapClassName="min-h-0 flex-1"
      scrollClassName="feed-panel-scroll game-log-scroll"
      fadeClassName="feed-panel-fade game-log-fade"
      entryClassName="feed-panel-entry"
      contentClassName="space-y-ui-2 type-body-small py-ui-2"
      renderRow={(entry) => entry.isPhase ? (
        <div className="game-log-phase flex items-center gap-ui-2 py-ui-2 select-none cursor-default type-caption text-ink-secondary">
          <span className="h-0.5 min-w-0 flex-1 bg-ink-muted opacity-50" aria-hidden="true" />
          <span>{entry.phase === "placement" ? "Placement phase" : "Main game"}</span>
          <span className="h-0.5 min-w-0 flex-1 bg-ink-muted opacity-50" aria-hidden="true" />
        </div>
      ) : entry.isDivider ? (
        <div className="game-log-turn flex items-center gap-ui-2 py-ui-2 select-none cursor-default type-caption text-ink-muted">
          <span className="h-px min-w-0 flex-1 bg-ink-muted opacity-30" aria-hidden="true" />
          <span className="min-w-0 text-center break-words opacity-60 saturate-50">
            <FeedTokenRow token={{ ...entry.player, emoji: null, variant: "turn" }} themeId={themeId} />’s turn
          </span>
          <span className="h-px min-w-0 flex-1 bg-ink-muted opacity-30" aria-hidden="true" />
        </div>
      ) : (
        <SelectableRow
          density="compact"
          className={`game-log-entry break-words ${entry.isServerEntry ? "italic text-ink-secondary" : "text-ink-primary"}`}
          current={entry.isActive ? "step" : false}
          onActivate={onEntrySelect ? (event) => {
            // Dragging text should copy it without seeking.
            const selection = event.currentTarget.ownerDocument.getSelection();
            if (event.detail > 0 && selection && !selection.isCollapsed) return;
            onEntrySelect(entry.key);
          } : undefined}
        >
          {entry.tokens.map((token, tokenIndex) => (
            <span key={`${entry.key}-${tokenIndex}`}
              data-log-copy={token.kind === "text" || token.kind === "player" ? undefined : entry.copyTokens[tokenIndex]}>
              <FeedTokenRow token={token} themeId={themeId} />
            </span>
          ))}
        </SelectableRow>
      )}
    />
  );
};

export const GameLogPanel = React.memo(GameLogPanelComponent);
GameLogPanel.displayName = "GameLogPanel";
