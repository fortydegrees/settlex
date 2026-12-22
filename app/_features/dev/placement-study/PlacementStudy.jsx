"use client";

/* eslint-disable @next/next/no-img-element -- Same local SVG artwork as the game. */
import React, { memo, useEffect, useReducer, useRef, useState } from "react";
import { getLongestRoadLength, getVictoryPoints } from "@settlehex/game-core";
import { ClockIcon, EllipsisHorizontalIcon } from "@heroicons/react/24/outline";
import {
  ArrowPathIcon, ArrowUturnLeftIcon, ArrowsPointingInIcon, CheckIcon,
  MagnifyingGlassPlusIcon, XMarkIcon,
} from "@heroicons/react/24/solid";
import { HeavyButton } from "../../../ui/HeavyButton";
import { Popover } from "../../../ui/Popover";
import { Presence } from "../../../ui/Presence";
import { SegmentedControl } from "../../../ui/SegmentedControl";
import { AnimatedCount } from "../../game/cards/AnimatedCount";
import { ResourceHand } from "../../game/cards/ResourceHand";
import { DockCard } from "../../game/hud/ActionsDock/DockCard";
import { MobileDevCardButton } from "../../game/hud/MobileDevCardButton";
import { MobileDevCardTray } from "../../game/hud/MobileDevCardTray";
import { MobileMetaFeedTrigger } from "../../game/hud/MobilePlayerCockpit";
import { OpponentPlayerBox } from "../../game/hud/OpponentPlayerBox";
import { useLocalPlayerDockModel } from "../../game/hud/useLocalPlayerDockModel";
import { ResourceDisplayContext, RESOURCE_DISPLAY_OPTIONS } from "../../game/hud/resourceDisplay";
import { SETTLEHEX_TABLE_BACKGROUND } from "../../theme/backgrounds";
import { SEAT_FALLBACK_COLOR_IDS } from "../../theme/playerColors";
import { getPieceSvgFile } from "../../theme/pieceAssets";
import { DEFAULT_THEME_ID as theme, getThemedSvgPath } from "../../theme/themes";
import { changeOpening, clearPreview, methods, openingCore, pieceLimits, remaining, startOpening, topology } from "./opening";
import { focusOn, home } from "./map";
import { OpeningFeed } from "./OpeningFeed";
import { PlacementMap } from "./PlacementMap";
import "../../theme/hudGlass.css";
import "./placementStudy.css";

const artwork = file => getThemedSvgPath(theme, file);
const piece = name => artwork(getPieceSvgFile(name, "red"));

const feedOptions = [
  { value: "below", label: "Chat below" },
  { value: "above", label: "Chat above" },
];

const layouts = [
  { value: "original", label: "Original" },
  { value: "light", label: "Light" },
  { value: "grouped", label: "Grouped" },
];
const scenes = [
  { value: "opening", label: "Opening" },
  { value: "hand", label: "Full hand" },
];

function StudyMenu({ state, send, open, setOpen, display, setDisplay, feed, setFeed, layout, setLayout, moved, onZoom }) {
  const { method, timer } = state;
  const pair = method === "pair";
  const close = callback => { setOpen(false); callback(); };
  return (
    <Popover open={open} onOpenChange={setOpen} align={feed === "below" ? "end" : "start"}
      triggerAriaLabel="Placement options"
      triggerClassName="settlehex-ui-button settlehex-ui-button-secondary settlehex-ui-button-utility settlehex-ui-game-utility h-11 w-11"
      triggerContent={<EllipsisHorizontalIcon className="size-5" aria-hidden="true" />}
      className="opening-options">
      <SegmentedControl label="Dock layout" value={layout} density="compact" options={layouts}
        onValueChange={value => close(() => setLayout(value))} />
      <SegmentedControl label="Practice scene" value={state.hand ? "hand" : "opening"} density="compact" options={scenes}
        onValueChange={value => close(() => send("scene", value))} />
      {!state.hand && <SegmentedControl label="Confirmation method" value={method} density="compact" options={methods}
        onValueChange={value => close(() => send("method", value))} />}
      <SegmentedControl label="Resources" value={display} density="compact" options={RESOURCE_DISPLAY_OPTIONS}
        onValueChange={setDisplay} />
      <SegmentedControl label="Game log and chat position" value={feed} density="compact" options={feedOptions}
        onValueChange={value => close(() => setFeed(value))} />
      <div className="opening-utilities">
        <label className="opening-timer-setting type-action-small">
          <ClockIcon aria-hidden="true" />
          {{ off: "No timer", standard: "Standard", fast: "Fast" }[timer]}
          <select className="type-action" aria-label="Practice timer. Changing this restarts placement." value={timer}
            onChange={event => close(() => send("timer", event.target.value))}>
            <option value="off">No timer</option>
            <option value="standard">{state.hand ? "Standard · 45s" : pair ? "Standard · 60s together" : "Standard · 60s then 10s"}</option>
            <option value="fast">{state.hand ? "Fast · 25s" : pair ? "Fast · 36s together" : "Fast · 36s then 6s"}</option>
          </select>
        </label>
        <button className="opening-tool settlehex-ui-focus" aria-label={moved ? "Fit board" : "Zoom in"}
          onClick={() => close(onZoom)}>
          {moved ? <ArrowsPointingInIcon /> : <MagnifyingGlassPlusIcon />}
        </button>
        <button className="opening-tool settlehex-ui-focus" aria-label="Restart placement"
          onClick={() => close(() => send("restart"))}><ArrowPathIcon /></button>
      </div>
      <div className="opening-motion-note opening-motion-reduced type-caption">Reduce Motion is on</div>
    </Popover>
  );
}

function Clock({ seconds }) {
  if (seconds == null) return null;
  return <span className="opening-clock type-hud-timer tabular-nums" data-urgent={seconds <= 5}>
    {Math.floor(seconds / 60)}:{String(seconds % 60).padStart(2, "0")}
  </span>;
}

function LocalSeat({ score, length }) {
  return (
    <div className="opening-seat" aria-label="You">
      <div className="opening-avatar mobile-player-avatar ring-2">
        <img alt="" draggable={false} src="/svgs/avatars/1f603.svg" />
        <span className="opening-score mobile-player-vp-badge type-hud-vp-mobile">
          <AnimatedCount value={score} ariaLabel={score + " victory points"} />
        </span>
      </div>
      <div className="opening-stats type-hud-award text-ink-hud-on-glass">
        <img alt="Longest road" src={artwork("icon_longest_road.svg")} draggable={false} />
        <AnimatedCount value={length} />
        <img alt="Largest army" src={artwork("icon_largest_army.svg")} draggable={false} />
        <span>0</span>
      </div>
    </div>
  );
}

const Opponent = memo(function Opponent({ core }) {
  const player = { ...core.playerStateById["1"], id: "1", name: "Ash", emoji: "😎", color: SEAT_FALLBACK_COLOR_IDS[1] };
  return (
    <aside className="opening-opponent" aria-label="Opponent">
      <OpponentPlayerBox player={player} core={core} coreTopology={topology} themeId={theme} />
    </aside>
  );
});

// Both scenes are inside a placement. Existing cards can be inspected,
// but no second action can start while choosing the piece.
const Inventory = memo(function Inventory({ settlement, road, hand, tray, setTray }) {
  const player = hand ? hand.playerStateById["0"] : {
    roadsRemaining: pieceLimits.roads - road, settlementsRemaining: pieceLimits.settlements - settlement,
    citiesRemaining: pieceLimits.cities,
  };
  const { dynamicActions, resourceCounts, visibleDevCards, devPlayableCountsByType } = useLocalPlayerDockModel({
    G: { core: hand, coreTopology: topology }, player: { ...player, id: "0" }, clientPlayerID: "0", themeId: theme,
    ctx: { currentPlayer: "0", activePlayers: { "0": hand ? "placeRoad" : "placement" } },
  });
  return (
    <div className="opening-supply" data-dealt={Boolean(hand)} data-tray={tray}>
      <div className="opening-build" inert={tray}>
        {dynamicActions.map(action => action && <DockCard key={action.name} action={action} />)}
      </div>
      <div className="opening-inventory mobile-player-inventory">
        <LocalSeat score={hand ? getVictoryPoints(hand, "0") : settlement}
          length={hand ? getLongestRoadLength(hand, topology, "0") : road} />
        <span className="mobile-player-divider" aria-hidden="true" />
        <div className="opening-hand">
          <ResourceHand readOnly compact themeId={theme} playerId="0" counts={resourceCounts} />
        </div>
        {hand && <div className="opening-deck">
          <MobileDevCardButton cards={visibleDevCards} playableCountsByType={devPlayableCountsByType}
            isOpen={tray} onToggle={() => setTray(!tray)} />
          <span className="settlehex-hud-piece-count-badge" aria-hidden="true">{visibleDevCards.length}</span>
        </div>}
      </div>
      <Presence show={tray} className="opening-tray">
        <MobileDevCardTray cards={visibleDevCards} playableCountsByType={devPlayableCountsByType} />
      </Presence>
    </div>
  );
});

function Commands({ state, send, expired, seconds, tray, setTray, children }) {
  const { stage, node, edge, method } = state;
  const done = stage === "complete", road = stage === "road";
  const pair = method === "pair";
  const selected = (road ? edge : node) != null;
  const finished = expired || done;
  const back = !finished && (selected || (pair && road));
  const ready = selected && (method === "dock" || pair);
  const action = finished ? "Try again" : pair && ready ? "Place both" :
    road ? (selected ? "Place road" : "Choose road") : "Place settlement";
  const reverse = pair ? "Change settlement" : "Clear selection";
  const ReverseIcon = pair ? ArrowUturnLeftIcon : XMarkIcon;
  return (
    <section aria-label="Your placement" className="opening-dock">
      <Inventory settlement={Number(done || (road && !pair))} road={Number(done)} hand={state.hand}
        tray={tray} setTray={setTray} />
      <div className="opening-controls" data-back={back} data-timed={seconds != null}>
        <div className="opening-access">{children}</div>
        <HeavyButton className="opening-back mobile-primary-turn-button" faceClassName="border"
          aria-label={reverse} disabled={!back} aria-hidden={!back} tabIndex={back ? 0 : -1}
          onClick={() => send("back")}>
          <ReverseIcon aria-hidden="true" />
        </HeavyButton>
        <HeavyButton disabled={!finished && !ready} aria-label={action}
          aria-hidden={method === "nearby" && selected && !finished || undefined}
          className="opening-primary mobile-primary-turn-button type-hud-status"
          faceClassName="mobile-primary-turn-button--end-turn border"
          onClick={() => send(finished ? "restart" : "confirm")}>
          <span className="opening-command">
            <span aria-live="polite" aria-atomic="true" className="opening-action">
              <span key={action + ready} className="opening-label settlehex-ui-motion-arrive">
                {finished ? <ArrowPathIcon /> : ready ? <CheckIcon /> :
                  <img alt="" draggable={false} src={piece(road ? "road" : "settlement")} />}
                <span>{expired ? "Time’s up" : action}</span>
              </span>
            </span>
            <Clock seconds={finished ? null : seconds} />
          </span>
        </HeavyButton>
      </div>
    </section>
  );
}

export function PlacementStudy() {
  const [opening, dispatch] = useReducer(changeOpening, undefined, () => startOpening());
  const [view, setView] = useState(home);
  const [options, setOptions] = useState(false);
  const [feed, setFeed] = useState("below");
  const [panel, setPanel] = useState(null);
  const [display, setDisplay] = useState("icons");
  const [layout, setLayout] = useState("light");
  const [tray, setTray] = useState(false);
  const map = useRef(null);
  const [now, setNow] = useState(0);
  const seconds = remaining(opening, now), expired = seconds === 0;
  const state = expired ? clearPreview(opening) : opening;
  const running = seconds != null && !expired && state.stage !== "complete";
  useEffect(() => {
    // Direct phone links keep the layout picker off the game surface.
    function applyLink() {
      const name = window.location.hash.slice(1);
      const hand = layouts.some(option => option.value === name);
      if (!hand && name !== "timed" && name !== "") return;
      const now = Date.now();
      setLayout(hand ? name : "light");
      setTray(false);
      setOptions(false);
      setPanel(null);
      setView(home);
      setNow(now);
      if (!hand) dispatch({ type: "timer", value: name === "timed" ? "standard" : "off", now });
      dispatch({ type: "scene", value: hand ? "hand" : "opening", now });
    }
    applyLink();
    window.addEventListener("hashchange", applyLink);
    return () => window.removeEventListener("hashchange", applyLink);
  }, []);
  useEffect(() => {
    if (!running) return;
    const tick = () => setNow(Date.now());
    const interval = window.setInterval(tick, 150);
    document.addEventListener("visibilitychange", tick);
    return () => { clearInterval(interval); document.removeEventListener("visibilitychange", tick); };
  }, [running]);

  function send(type, value) {
    const t = Date.now();
    if (type === "method" && state.method === value) return;
    if (type === "scene" && Boolean(state.hand) === (value === "hand")) return;
    if (["method", "restart", "timer", "scene"].includes(type)) setView(home);
    setTray(false);
    setNow(t);
    dispatch({ type, value, now: t });
  }
  const moved = view.zoom > 1 || Math.abs(view.x) > 1 || Math.abs(view.y) > 1;
  const toggleZoom = () => setView(moved ? home : focusOn(state.node, map.current.clientWidth, map.current.clientHeight));
  const settings = <StudyMenu state={state} open={options} setOpen={setOptions} send={send}
    layout={layout} setLayout={setLayout} display={display} setDisplay={setDisplay}
    feed={feed} setFeed={setFeed} moved={moved} onZoom={toggleZoom} />;
  const triggers = <MobileMetaFeedTrigger activePanel={panel} onOpen={setPanel} />;
  return (
    <main className="opening-study type-body" style={{ background: SETTLEHEX_TABLE_BACKGROUND }}
      data-stage={state.stage} data-method={state.method} data-expired={expired} data-layout={layout}
      aria-label="1v1 placement practice" onPointerDownCapture={e => {
        if (tray && !e.target.closest(".opening-deck, .opening-tray")) setTray(false);
      }} onKeyDown={e => {
        // A dismissing popover or sheet may already have handled Escape.
        if (e.key !== "Escape" || e.defaultPrevented || options || panel) return;
        if (tray) setTray(false);
        else send("back");
      }}>
      <Opponent core={state.hand ?? openingCore} />
      <div className="opening-methods">{feed === "below" ? settings : triggers}</div>
      <PlacementMap mapRef={map} state={state} view={view} setView={setView} expired={expired} send={send} inert={options || Boolean(panel) || tray} />
      <ResourceDisplayContext.Provider value={display}>
        <Commands state={state} send={send} expired={expired} seconds={seconds} tray={tray} setTray={setTray}>
          {feed === "below" ? triggers : settings}
        </Commands>
        <OpeningFeed state={state} panel={panel} setPanel={setPanel} />
      </ResourceDisplayContext.Provider>
    </main>
  );
}
