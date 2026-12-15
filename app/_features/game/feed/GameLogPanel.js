import React, { useMemo, useState } from "react";
import { ArrowDownIcon, ClockIcon, TrophyIcon } from "@heroicons/react/24/outline";
import { copyGameLogSelection, getGameLogCopyTokens } from "./gameLogCopy";
import { buildGameLogRows } from "./gameLogRows";
import { buildGameLogSeekRows, findGameLogGroupKey, groupGameLogRows } from "./gameLogGroups";
import { getGameLogArrivalKeys } from "./feedArrival";
import { FeedPanel } from "./FeedPanel";
import { FeedTokenRow } from "./FeedTokenRow";
import { GameLogIcon } from "./GameLogIcon";
import { IconButton } from "../../../ui/IconButton";
import { SelectableRow } from "../../../ui/SelectableRow";
import { PlayerAvatarEmoji } from "../../account/PlayerAvatarEmoji";
import { getPlayerColorOption } from "../../theme/playerColors";

const WIN_REASONS = {
  Resignation: "resigned",
  "Disconnect Forfeit": "failed to reconnect",
  "AFK Forfeit": "did not respond",
};

const playerName = (playerMap, id) => {
  const value = playerMap?.[id];
  return typeof value === "string" ? value : value?.name ?? (id != null ? `Player ${id}` : null);
};

export const getGameLogWinDetail = (row, playerMap = {}) => {
  const verb = WIN_REASONS[row.reason];
  if (verb && row.loserId != null) return `${playerName(playerMap, row.loserId)} ${verb}`;
  return row.turnNumber != null ? `Turn ${row.turnNumber}` : null;
};

const PhaseGlyph = ({ phase }) => (
  <svg viewBox="0 0 16 16" aria-hidden="true">
    {phase === "placement"
      ? <path d="M8 1.5l5.6 3.25v6.5L8 14.5l-5.6-3.25v-6.5z" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" />
      : <path d="M5 3.5l8 4.5-8 4.5z" fill="currentColor" />}
  </svg>
);

const GameLogPanelComponent = ({
  desktopFeed = false,
  entries = [],
  playerMap = {},
  boardTiles,
  phase,
  currentPlayerId,
  currentTurn,
  themeId,
  activeEntryKey = null,
  onEntrySelect,
  seekIndexByKey,
  arrivalMode = onEntrySelect || activeEntryKey != null ? "quiet" : "live",
  headerClassName = "settlehex-ui-feed-header px-ui-4 py-ui-2 type-action-small text-ink-secondary",
  rootClassName = "fixed left-ui-4 bottom-ui-4 w-72 md:w-80 xl:w-96 z-30 pointer-events-auto",
  panelClassName = "settlehex-ui-hud flex h-[20vh] xl:h-[24vh] flex-col select-text overflow-hidden",
}) => {
  const flat = useMemo(() => buildGameLogRows(entries, playerMap, { tiles: boardTiles, phase,
    currentPlayerId: arrivalMode === "live" ? currentPlayerId : null, currentTurn }),
  [entries, playerMap, boardTiles, phase, currentPlayerId, currentTurn, arrivalMode]);
  const groups = useMemo(() => groupGameLogRows(flat, seekIndexByKey), [flat, seekIndexByKey]);
  const rows = useMemo(() => buildGameLogSeekRows(groups, seekIndexByKey), [groups, seekIndexByKey]);
  const keys = flat.filter((row) => row.entry).map((row) => row.key);
  const [arrival, setArrival] = useState(() => ({ keys, mode: arrivalMode, newKeys: new Set() }));
  if (arrival.mode !== arrivalMode || keys.length !== arrival.keys.length ||
      keys.some((key, index) => key !== arrival.keys[index])) {
    const liveUpdate = arrival.mode === "live" && arrivalMode === "live";
    setArrival({ keys, mode: arrivalMode,
      newKeys: new Set(getGameLogArrivalKeys(arrival.keys, keys, liveUpdate)) });
  }
  const activeGroupKey = useMemo(() => findGameLogGroupKey(rows, activeEntryKey), [rows, activeEntryKey]);

  const selectHandler = (key) => onEntrySelect ? (event) => {
    // Dragging text should copy it without seeking.
    const selection = event.currentTarget.ownerDocument.getSelection();
    if (event.detail > 0 && selection && !selection.isCollapsed) return;
    onEntrySelect(key);
  } : undefined;

  const renderLine = (line) => {
    const copyTokens = getGameLogCopyTokens(line.tokens);
    const renderedTokens = line.tokens.map((token, tokenIndex) => (
      <span key={`${line.key}-${tokenIndex}`}
        data-log-copy={token.kind === "text" || token.kind === "player" ? undefined : copyTokens[tokenIndex]}>
        <FeedTokenRow token={token} themeId={themeId} />
      </span>
    ));
    const tileStart = line.isPlacementSettlement ? line.tokens.findIndex(token => token.kind === "tileDestination") : -1;
    return (
      <div
        key={line.key}
        className={[
          "game-log-entry settlehex-ui-log-line feed-panel-entry",
          line.nested && !line.icon ? "settlehex-ui-log-line-nested" : "",
          line.isServerEntry ? "italic text-ink-secondary" : line.nested ? "text-ink-secondary" : "text-ink-primary",
        ].join(" ")}
        data-feed-arrival={arrival.newKeys.has(line.key) ? "true" : undefined}
      >
        {line.nested && !line.icon ? null : <GameLogIcon icon={line.icon} playerMap={playerMap} themeId={themeId} />}
        <span className="settlehex-ui-log-text">
          {tileStart === -1 ? renderedTokens : (
            <>
              {renderedTokens.slice(0, tileStart)}
              <span className="settlehex-ui-log-placement-tiles">{renderedTokens.slice(tileStart)}</span>
            </>
          )}
          {line.timedOut ? (
            <span className="settlehex-ui-log-tag type-caption text-ink-secondary" data-log-copy=" (timed out)">
              <ClockIcon aria-hidden="true" />timed out
            </span>
          ) : null}
        </span>
      </div>
    );
  };

  const renderWin = (row) => {
    const detail = getGameLogWinDetail(row, playerMap);
    const { gradient } = getPlayerColorOption(row.winner?.color);
    return (
      <div className="game-log-entry settlehex-ui-log-win feed-panel-entry"
        data-feed-arrival={row.entryKeys.some((key) => arrival.newKeys.has(key)) ? "true" : undefined}>
        <span aria-hidden="true" data-log-copy="" className={`settlehex-ui-log-winner-avatar bg-gradient-to-t ${gradient}`}>
          <PlayerAvatarEmoji emoji={row.winner?.emoji || "🤠"} />
        </span>
        <span className="flex min-w-0 flex-col">
          <span className="type-action text-ink-primary">
            {row.winner ? <><FeedTokenRow token={{ ...row.winner, emoji: null }} themeId={themeId} /> wins</> : "Match finished"}
          </span>
          {detail ? <span className="type-caption text-ink-highlight" data-log-copy={` · ${detail}`}>{detail}</span> : null}
        </span>
        <TrophyIcon aria-hidden="true" className="settlehex-ui-log-trophy text-ink-highlight" />
      </div>
    );
  };

  return (
    <FeedPanel
      desktopFeed={desktopFeed ? "log" : undefined}
      renderScrollToLatest={desktopFeed ? (onClick) => (
        <IconButton variant="utility" aria-label="Scroll to latest" className="h-9 w-9 shadow-md" onClick={onClick}>
          <ArrowDownIcon aria-hidden="true" strokeWidth={2.5} />
        </IconButton>
      ) : undefined}
      title="Game Log"
      onCopy={copyGameLogSelection}
      rows={rows}
      arrivalMode={arrivalMode}
      animateRows={false}
      autoScrollKey={flat.map((row) => row.key).join("\u0000")}
      activeRowKey={activeGroupKey}
      rootClassName={rootClassName}
      panelClassName={panelClassName}
      headerClassName={headerClassName}
      autoScrollIdleMs={null}
      trackPanelInteraction
      contentWrapClassName="min-h-0 flex-1"
      scrollClassName="feed-panel-scroll game-log-scroll"
      fadeClassName="feed-panel-fade game-log-fade"
      entryClassName="feed-panel-entry"
      contentClassName="settlehex-ui-log-list type-body-small py-ui-2"
      renderRow={(row) => {
        if (row.isPhase) {
          return (
            <div className="game-log-phase settlehex-ui-log-phase">
              <span className="settlehex-ui-log-rule" aria-hidden="true" />
              <span className="settlehex-ui-log-phase-tag type-caption text-ink-secondary">
                <PhaseGlyph phase={row.phase} />
                {row.phase === "placement" ? "Placement" : "Main game"}
                {row.phase === "main" && row.player ? (
                  <>
                    <span aria-hidden="true">·</span>
                    <span data-player-name="">
                      <FeedTokenRow token={{ ...row.player, variant: "turn" }} themeId={themeId} />
                    </span>
                  </>
                ) : null}
              </span>
              <span className="settlehex-ui-log-rule" aria-hidden="true" />
            </div>
          );
        }
        if (row.isDivider) {
          return (
            <div className="game-log-turn settlehex-ui-log-turn type-caption">
              <span className="settlehex-ui-log-rule" aria-hidden="true" />
              {row.player ? <FeedTokenRow token={{ ...row.player, variant: "turn" }} themeId={themeId} /> : null}
              {row.turnNumber != null ? <span className="text-ink-muted">Turn {row.turnNumber}</span> : null}
              <span className="settlehex-ui-log-rule" aria-hidden="true" />
            </div>
          );
        }
        if (row.isWin) {
          return (
            <SelectableRow density="compact" className="settlehex-ui-log-target"
              current={activeGroupKey === row.key ? "step" : false} onActivate={selectHandler(row.key)}>
              {renderWin(row)}
            </SelectableRow>
          );
        }
        const activeKey = String(activeEntryKey);
        return (
          <div className="settlehex-ui-log-beat"
            data-current={activeGroupKey === row.key && row.targets.length > 1 ? "true" : undefined}>
            {row.targets.map((target) => (
              <SelectableRow
                key={target.key}
                density="compact"
                className="settlehex-ui-log-target"
                current={target.lines.some((line) => line.key === activeKey || line.entryKeys?.includes(activeKey)) ? "step" : false}
                onActivate={selectHandler(target.key)}
              >
                {target.lines.map((line) => line.isWin
                  ? <React.Fragment key={line.key}>{renderWin(line)}</React.Fragment>
                  : renderLine(line))}
              </SelectableRow>
            ))}
          </div>
        );
      }}
    />
  );
};

export const GameLogPanel = React.memo(GameLogPanelComponent);
GameLogPanel.displayName = "GameLogPanel";
