"use client";

import React, { useCallback, useLayoutEffect, useMemo, useRef, useState } from "react";
import { ChartBarIcon, ChevronDownIcon, ChevronUpIcon } from "@heroicons/react/24/outline";
import { Drawer } from "vaul";
import {
  META_PANEL_FRAME_CLASS_NAME,
  META_PANEL_GLASS_STYLE,
  META_PANEL_HEADER_CLASS_NAME,
} from "../../game/feed/metaPanelChrome";
import { duelSideWidth } from "../../game/mobile-duel/mobileDuel";
import { duelHudScale } from "../../game/hud/desktopDuelLayout";
import useWindowSize from "../../../../lib/client/useWindowSize";
import { Button } from "../../../ui/Button";
import { Disclosure } from "../../../ui/Disclosure";
import { SegmentedControl } from "../../../ui/SegmentedControl";
import { Switch } from "../../../ui/Switch";
import { Select } from "../../../ui/Select";
import { GameLogIcon } from "../../game/feed/GameLogIcon";
import { Tooltip, TooltipProvider } from "../../../ui/Tooltip";
import { describeReplayEvent, getMomentIcon } from "../replayReview";
import { ReplayAnalysisChart } from "./ReplayAnalysisChart";
import { ReplayScoreChart } from "./ReplayScoreChart";
import { ReplaySettleGraphSection } from "./ReplaySettleGraphSection";
import { ReplayStepControls } from "./ReplayStepControls";
import {
  REPLAY_RAIL_MIN_WIDTH,
  REPLAY_RAIL_WIDTH_CLASS_NAME,
  getReplayDiagnosticLines,
  getReplayMobileDockClassName,
  isReplayChartOpen,
  getSegmentedReplayPerspectiveOptions,
  shouldUseSegmentedReplayPerspective,
} from "./replayPanelLayout";
import "./ReplayPanel.css";

// The chart can expand inside an already full panel. Watch its contents
// as well as the viewport, without re-rendering the chart on each scroll.
function ReplayScroller({ children, className = "" }) {
  const ref = useRef(null);
  useLayoutEffect(() => {
    const viewport = ref.current;
    const update = () => {
      const { scrollTop, scrollHeight, clientHeight } = viewport;
      const range = scrollHeight - clientHeight;
      viewport.toggleAttribute("data-more-above", range > 1 && scrollTop > 1);
      viewport.toggleAttribute("data-more-below", range > 1 && range - scrollTop > 1);
    };
    const observer = new ResizeObserver(update);
    observer.observe(viewport);
    observer.observe(viewport.firstElementChild);
    viewport.addEventListener("scroll", update);
    update();
    return () => {
      observer.disconnect();
      viewport.removeEventListener("scroll", update);
    };
  }, []);
  return (
    <div ref={ref} className={`replay-scroll feed-panel-scroll feed-panel-fade min-h-0 overflow-y-auto ${className}`}>
      <div className="flow-root">{children}</div>
    </div>
  );
}

function ReplayScoreHistory({ moments, playerMap, onJump, ...chartProps }) {
  const [moment, setMoment] = useState(null);
  const preview = moments.includes(moment) ? {
    moment,
    icon: <GameLogIcon icon={getMomentIcon(moment)} playerMap={playerMap} />,
  } : null;
  const columns = moments.length > 7 ? 4 : moments.length;
  return (
    <ReplayScoreChart {...chartProps} preview={preview}>
      {moments.length > 0 && (
        <TooltipProvider delay={180}>
          <div role="group" aria-label="Jump to a key moment"
            className="mt-ui-2 grid gap-ui-0.5" style={{ gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))` }}>
            {moments.map((item) => {
              const label = `Turn ${item.turn} · ${item.title}`;
              const selected = chartProps.currentEventIndex === item.eventIndex;
              // A previous button can lose focus after the pointer has entered the next one.
              const clearPreview = () => setMoment(current => current === item ? null : current);
              return (
                <Tooltip key={`${item.kind}-${item.eventIndex}`} label={label} triggerAriaLabel={label} side="bottom">
                  <Button variant={selected ? "secondary" : "subtle"} aria-current={selected ? "step" : undefined}
                    size="sm" className="min-h-[3rem] min-w-0 !p-ui-0"
                    onPointerEnter={(event) => {
                      if (event.pointerType !== "touch") setMoment(item);
                    }}
                    onPointerLeave={clearPreview}
                    onPointerCancel={clearPreview}
                    onFocus={(event) => {
                      if (event.currentTarget.matches(":focus-visible")) setMoment(item);
                    }}
                    onBlur={clearPreview}
                    onClick={() => onJump(item.eventIndex)}>
                    <span className="flex flex-col items-center type-caption">
                      <GameLogIcon icon={getMomentIcon(item)} playerMap={playerMap} />
                      T{item.turn}
                    </span>
                  </Button>
                </Tooltip>
              );
            })}
          </div>
        </TooltipProvider>
      )}
    </ReplayScoreChart>
  );
}

export function ReplayPanel({
  preview = false,
  replaySeekRef,
  replayPanelTriggerRef,
  statsTriggerRef,
  onStats,
  moments = [],
  revealedScores,
  timeline,
  currentEvent,
  currentEventIndex,
  perspectiveId,
  revealAllHands = true,
  onRevealAllHandsChange,
  victoryTarget,
  replayMetadata = null,
  showDiagnostics = false,
  // Prototype: post-game production analysis (deriveProductionAnalysis).
  // Only dev surfaces pass it today; without it the panel is unchanged.
  analysis = null,
  // Stored SettleGraph analysis for the shown position: { view, enabled,
  // onEnabledChange, selectedRank, onSelectRank }. Absent without analysis.
  settleGraph = null,
  open,
  mobileOpen,
  chartOpen: chartPreference = false,
  onOpenChange,
  onMobileOpenChange,
  onChartOpenChange,
  onPerspectiveChange,
  onPreviousEvent,
  onNextEvent,
  onPreviousTurn,
  onNextTurn,
  onSeek,
}) {
  const { width, height, isMeasured } = useWindowSize();
  const hudScale = timeline.players.length === 2 ? duelHudScale({ width, height }) : 1;
  const [chartMode, setChartMode] = useState("score");
  const isPhoneLayout = isMeasured && width < REPLAY_RAIL_MIN_WIDTH;
  const sideWidth = isPhoneLayout && timeline.players.length === 2
    ? duelSideWidth({ width, height }) : 0;
  const chartOpen = isReplayChartOpen({ width, height, perspectiveId, preference: chartPreference });
  const eventCount = timeline.events.length;
  const preserveBoardPointerDown = useCallback((event) => {
    // Keep the tray in place while a postgame action opens above it.
    if (event.target?.closest?.("[data-replay-results-trigger]")) {
      event.preventDefault();
      return;
    }
    event.preventDefault = () => {};
  }, []);
  const stepProps = {
    replaySeekRef,
    currentEventIndex,
    eventCount: timeline.events.length,
    turnStarts: timeline.turnStarts,
    onPreviousEvent,
    onNextEvent,
    onPreviousTurn,
    onNextTurn,
    onSeek,
  };
  const segmentedPerspectiveOptions = getSegmentedReplayPerspectiveOptions(
    timeline.players
  );
  const useSegmentedPerspective = shouldUseSegmentedReplayPerspective(
    timeline.players
  );
  const renderPerspectiveControl = () =>
    useSegmentedPerspective ? (
      <SegmentedControl label="Replay perspective" density="compact"
        value={perspectiveId ?? null} onValueChange={onPerspectiveChange}
        options={segmentedPerspectiveOptions.map(option => ({
          value: option.id ?? null,
          label: <span title={option.name}>{option.name}</span>,
        }))} />
    ) : (
      <label className="block">
        <span className="sr-only">Replay perspective</span>
        <Select
          className="w-full"
          value={perspectiveId ?? "board"}
          aria-label="Replay perspective"
          onChange={(event) =>
            onPerspectiveChange(
              event.target.value === "board" ? null : event.target.value
            )
          }
        >
          <option value="board">Board</option>
          {timeline.players.map((player) => (
            <option key={player.id} value={player.id}>
              {player.name}
            </option>
          ))}
        </Select>
      </label>
    );
  const includeCards = revealAllHands && Boolean(revealedScores);
  const visibleMoments = moments.filter((moment) => includeCards || moment.kind !== "winningPurchase");
  const summary = describeReplayEvent({
    event: currentEvent, playerMap: timeline.playerMap ?? {}, perspectiveId, revealAllHands, moments: visibleMoments,
  });
  const actor = timeline.playerMap?.[summary.playerId];
  const displayTurn = currentEvent?.displayTurn ?? currentEvent?.turn;
  const turnText = displayTurn ? `Turn ${displayTurn}` : "Setup";
  const narrowDock = perspectiveId != null && width < 360;
  const eventArt = summary.icon && <GameLogIcon icon={summary.icon} playerMap={timeline.playerMap} />;
  const eventSummary = (
    <div className="mt-ui-1">
      <div className="flex items-center justify-between gap-ui-1.5 type-caption tabular-nums text-ink-secondary">
        <span className="min-w-0 truncate" title={summary.detail}>{turnText}{actor ? ` · ${actor.name}` : ""}</span>
        <Switch checked={revealAllHands} onCheckedChange={onRevealAllHandsChange}
          className="!w-fit shrink-0 !gap-ui-2" data-motion="quick">
          Show hands
        </Switch>
      </div>
      <div className="flex h-9 items-center gap-ui-2 type-action text-ink-primary" title={summary.detail} aria-live="polite" aria-atomic="true">
        {eventArt}
        <span className="min-w-0 truncate"><span className="sr-only">{actor ? actor.name + " " : ""}</span>{summary.text}</span>
      </div>
    </div>
  );
  const diagnostics = getReplayDiagnosticLines({ replayMetadata, currentEvent, showDiagnostics }).map((line, index) => (
    <p key={index} className="mt-ui-2 type-caption text-ink-secondary">{line}</p>
  ));
  const controls = (
    <>
      {renderPerspectiveControl()}
      {eventSummary}
      <ReplayStepControls {...stepProps} />
      {diagnostics}
    </>
  );
  const settleGraphSection = settleGraph ? (
    <ReplaySettleGraphSection players={timeline.players} {...settleGraph} />
  ) : null;
  const displayTurnStarts = useMemo(() => timeline.turnStarts.map(({ turn, eventIndex }) => ({
    turn: timeline.events[eventIndex]?.displayTurn ?? turn,
    eventIndex,
  })).filter(({ turn }, index) => turn > 0 || index === 0), [timeline]);
  const jumpToMoment = (eventIndex) => {
    onSeek(eventIndex);
    if (isPhoneLayout) onMobileOpenChange(false);
  };
  const scoreOnlyChart = (
    <ReplayScoreHistory
      players={timeline.players}
      scoreSeries={includeCards ? revealedScores : timeline.scoreSeries}
      moments={visibleMoments}
      includeCards={includeCards}
      playerMap={timeline.playerMap}
      onJump={jumpToMoment}
      turnStarts={displayTurnStarts}
      currentEventIndex={currentEventIndex}
      eventCount={eventCount}
      victoryTarget={victoryTarget}
      perspectiveId={perspectiveId}
      onSeek={onSeek}
    />
  );
  // Keep the shortcut available even when the score chart is collapsed.
  const statsButton = onStats && (
    <Button ref={statsTriggerRef} variant="subtle" size="sm" className="w-full"
      aria-haspopup="dialog" onClick={onStats}>
      <ChartBarIcon className="h-5 w-5" strokeWidth={2} aria-hidden="true" />
      Match stats
    </Button>
  );
  const chartTitle = analysis ? "Match charts" : "Score over time";
  const scoreChart = analysis ? (
    <div className="space-y-ui-3">
      <SegmentedControl label="Chart" density="compact" value={chartMode} onValueChange={setChartMode}
        options={[{ value: "score", label: "Score" }, { value: "luck", label: "Dice luck" }, { value: "production", label: "Production" }]} />
      {chartMode === "score" ? scoreOnlyChart : (
        <ReplayAnalysisChart players={timeline.players} analysis={analysis} mode={chartMode}
          turnStarts={displayTurnStarts} currentEventIndex={currentEventIndex} eventCount={eventCount}
          perspectiveId={perspectiveId} onSeek={onSeek} />
      )}
    </div>
  ) : scoreOnlyChart;
  // The compact dock hides the rail, so this thin bar is the only cue to how
  // far through the match the collapsed dock is sitting.
  const progressPercent =
    (currentEventIndex / Math.max(eventCount - 1, 1)) * 100;

  if (!isMeasured || (preview && isPhoneLayout)) return null;

  return (
    <>
      {!isPhoneLayout ? (
        <aside
          className={`pointer-events-auto fixed right-4 top-[var(--replay-top)] z-[45] [--replay-top:5.25rem] ${REPLAY_RAIL_WIDTH_CLASS_NAME}`}
          data-replay-panel="desktop"
          style={{
            zoom: hudScale,
            "--duel-hud-scale": hudScale,
            "--replay-viewport": `calc(100dvh / ${hudScale})`,
            "--replay-bottom": perspectiveId == null ? "4rem" : "15rem",
          }}
          data-live-finish={preview || undefined}
          inert={preview}
          data-allow-interaction="true"
        >
          <Disclosure
            open={open}
            onOpenChange={onOpenChange}
            className="settlehex-ui-hud relative overflow-clip select-none"
            contentClassName="flex max-h-[calc(var(--replay-viewport)-var(--replay-top)-var(--replay-bottom))] flex-col"
            trigger={
              <button type="button" ref={replayPanelTriggerRef}
                className={`${META_PANEL_HEADER_CLASS_NAME} settlehex-ui-focus settlehex-ui-focus-inset settlehex-ui-motion-feedback w-full hover:bg-decoration-fill hover:text-ink-primary ${open ? "rounded-t-panel" : "rounded-panel !border-transparent"}`}
                aria-label={open ? "Minimize replay panel" : "Restore replay panel"}>
                Replay
                <span className="settlehex-ui-motion-presence type-caption tabular-nums" data-open={String(!open)}>
                  {preview && !currentEvent ? null : turnText}
                </span>
              </button>
            }
          >
            <ReplayScroller>
              <div className="relative z-10 shrink-0 px-ui-3.5 pb-ui-3 pt-ui-3">
                {controls}
                {settleGraphSection}
              </div>
              <Disclosure open={chartOpen} onOpenChange={onChartOpenChange}
                className="relative z-10" contentClassName="border-t border-edge-subtle bg-decoration-fill px-ui-3.5 pb-ui-3.5 pt-ui-3"
                trigger={<button
                  type="button"
                  className={`settlehex-ui-focus settlehex-ui-focus-inset relative z-10 flex shrink-0 items-center justify-between gap-ui-2 border-t border-edge-subtle px-ui-3.5 py-ui-2.5 text-left settlehex-ui-motion-feedback hover:bg-surface-hover ${
                    chartOpen ? "bg-surface-hover" : "bg-decoration-fill"
                  }`}
                >
                  <span className="type-action-small text-ink-primary">
                    {chartTitle}
                  </span>
                  <span
                    className={`grid h-[1.625rem] w-[1.625rem] place-items-center rounded-small bg-surface-hover text-ink-secondary settlehex-ui-disclosure-indicator ${
                      chartOpen ? "rotate-180" : ""
                    }`}
                    aria-hidden="true"
                  >
                    <ChevronDownIcon className="h-3.5 w-3.5" />
                  </span>
                </button>}>
                {scoreChart}
              </Disclosure>
            </ReplayScroller>
            {statsButton && <div className="relative z-10 shrink-0 px-ui-3.5 py-ui-2">{statsButton}</div>}
          </Disclosure>
        </aside>
      ) : null}

      {isPhoneLayout ? (
        <Drawer.Root
          open={mobileOpen}
          onOpenChange={onMobileOpenChange}
          direction="bottom"
          dismissible
          modal={false}
          noBodyStyles
        >
          <div
            className={getReplayMobileDockClassName(perspectiveId, Boolean(sideWidth))}
            data-replay-mobile-dock="true"
            data-side-hands={sideWidth || undefined}
            style={sideWidth ? { "--duel-side": `${sideWidth}px` } : undefined}
            data-allow-interaction="true"
          >
            <div
              className={`${META_PANEL_FRAME_CLASS_NAME} pointer-events-auto h-auto p-ui-2`}
            >
              <div
                className="pointer-events-none absolute inset-0 rounded-[inherit]"
                style={META_PANEL_GLASS_STYLE}
                aria-hidden="true"
              />
              <div className="relative z-10 flex items-center gap-ui-1">
                <Drawer.Trigger asChild>
                  <button type="button" ref={replayPanelTriggerRef}
                    aria-label="Open replay tray" title={`${turnText}, ${summary.detail}`}
                    className="settlehex-ui-focus settlehex-ui-motion-feedback min-w-0 flex-1 rounded-small px-ui-1 text-left hover:bg-surface-hover">
                    <span className="flex items-center justify-between type-caption text-ink-secondary">
                      <span className="flex min-w-0 items-center gap-ui-1">
                        {narrowDock && eventArt}
                        <span className="truncate">{displayTurn ? `T${displayTurn}` : turnText}{actor && !narrowDock ? ` · ${actor.name}` : ""}</span>
                      </span>
                      <ChevronUpIcon className="h-4 w-4 shrink-0" aria-hidden="true" />
                    </span>
                    <span className="flex h-6 items-center gap-ui-1 type-caption text-ink-primary">
                      {!narrowDock && eventArt}
                      <span className="min-w-0 truncate">{summary.compact ?? summary.text}</span>
                    </span>
                    <span className="relative mt-ui-0.5 block h-1 rounded-pill bg-surface-hover" aria-hidden="true">
                      <span className="absolute inset-y-0 left-0 rounded-pill settlehex-ui-replay-progress" style={{ width: `${progressPercent}%` }} />
                    </span>
                  </button>
                </Drawer.Trigger>
                <ReplayStepControls {...stepProps} compact />
              </div>
            </div>
          </div>

          <Drawer.Portal>
            <Drawer.Content
              className="settlehex-ui-pane !bg-surface-solid !backdrop-filter-none fixed inset-x-0 bottom-0 z-[70] mx-auto flex max-h-[min(88dvh,44rem,calc(100dvh-4.5rem))] w-full max-w-[30rem] flex-col overflow-hidden rounded-b-none p-ui-4 outline-none motion-reduce:!animate-none motion-reduce:!transition-none motion-reduce:!duration-0"
              onPointerDownOutside={preserveBoardPointerDown}
              data-allow-interaction="true"
            >
              <Drawer.Handle className="!mx-auto !mb-ui-1 !mt-ui-0 !h-1.5 !w-14 !rounded-pill settlehex-ui-replay-handle" />
              <Drawer.Title>
                <Drawer.Close asChild>
                  <button type="button" aria-label="Close replay tray"
                    className="settlehex-ui-focus settlehex-ui-motion-feedback flex min-h-[2.75rem] w-full items-center rounded-control type-section text-ink-primary hover:bg-decoration-fill">
                    Replay
                  </button>
                </Drawer.Close>
              </Drawer.Title>
              <Drawer.Description className="sr-only">
                Replay navigation and victory point history.
              </Drawer.Description>
              <ReplayScroller className="mt-ui-1">
                {controls}
                {settleGraphSection}
                <Disclosure open={chartOpen} onOpenChange={onChartOpenChange}
                  contentClassName="mt-ui-3" trigger={<button
                  type="button"
                  className="settlehex-ui-button settlehex-ui-button-secondary settlehex-ui-focus mt-ui-3 flex min-h-[2.75rem] w-full items-center justify-between gap-ui-2 px-ui-3.5 text-left"
                >
                  <span className="type-action-small text-ink-primary">
                    {chartTitle}
                  </span>
                  <ChevronDownIcon aria-hidden="true" className={`h-4 w-4 shrink-0 settlehex-ui-disclosure-indicator ${chartOpen ? "rotate-180" : ""}`} />
                </button>}>
                  {scoreChart}
                </Disclosure>
              </ReplayScroller>
              {statsButton && <div className="mt-ui-3 shrink-0">{statsButton}</div>}
            </Drawer.Content>
          </Drawer.Portal>
        </Drawer.Root>
      ) : null}
    </>
  );
}
