"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { Client } from "boardgame.io/react";
import { ArrowPathIcon } from "@heroicons/react/24/solid";
import { ArrowDownIcon, ArrowUpIcon, BuildingLibraryIcon } from "@heroicons/react/20/solid";
import { SegmentedControl } from "../../../ui/SegmentedControl";
import { Select } from "../../../ui/Select";
import { Button } from "../../../ui/Button";
import { getPlayerColorOption } from "../../theme/playerColors";
import { DEFAULT_RESOURCE_DISPLAY, RESOURCE_DISPLAY_OPTIONS, ResourceDrawerPreview } from "../../game/hud/resourceDisplay";
import { TradeRatePreview } from "../../game/cards/tradeTag";
import { createSandboxGame } from "../sandbox/createSandboxGame";
import { cloneSandboxPreset } from "../sandbox/presets";
import { SandboxBoardShell } from "../sandbox/SandboxBoardShell";
import { StudyDrawer, TradeStudyLayout } from "./StudyDrawer";
import { OfferTray } from "./OfferDrawer";
import "./tradeStudy.css";
import "./offerDrawer.css";

function createTradePreset() {
  const preset = cloneSandboxPreset("trade-ready");
  const G = preset.devScenarioState;
  G.core.playerStateById["0"].resources = ["Wood", "Wood", "Wood", "Wood", "Sheep", "Ore", "Ore", "Ore", "Ore"];
  const buildings = G.core.buildingsByNodeId;
  const ports = G.coreTopology.portsByNodeId;
  // Put this seat on a real ore port so different payment choices produce
  // different quotes through the normal game rules.
  const oreNode = Object.keys(ports).find(node => ports[node] === "Ore" && !buildings[node]);
  const owned = Object.keys(buildings).filter(node => buildings[node].ownerId === "0");
  const from = owned.find(node => ports[node]) ?? owned[0];
  if (oreNode && from) {
    buildings[oreNode] = buildings[from];
    delete buildings[from];
  }
  return preset;
}

const firstLayouts = [{ value: "icons", label: "Bank icons" }, { value: "cards", label: "Card stacks" }];
const offerLayouts = [{ value: "rows", label: "Card rows" }, { value: "tray", label: "Offer tray" }];
const rateOptions = [{ value: "ports", label: "Port badges" }, { value: "text", label: "Text rates" }];
const tileHoverOptions = [{ value: "still", label: "Still" }, { value: "lift", label: "Lift" }];
const rowCueOptions = [
  { value: "labels", label: "Give / Get" },
  { value: "visual", label: "Bank / You" },
  { value: "resources", label: "Resources only" },
];
const actionOptions = [
  { value: "trade", label: "Trade" }, { value: "discard", label: "Discard" },
  { value: "year-of-plenty", label: "Year of Plenty" }, { value: "monopoly", label: "Monopoly" },
];

function StudyTradeRowMarker({ side, player }) {
  const receive = side === "receive";
  const Arrow = receive ? ArrowDownIcon : ArrowUpIcon;
  return <span className="study-trade-row-marker" aria-hidden="true">
    {receive ? <BuildingLibraryIcon className="study-trade-bank" /> :
      <span className={`study-trade-avatar settlehex-ui-avatar grid place-items-center rounded-pill bg-gradient-to-br ${getPlayerColorOption(player?.color).gradient}`}>
        {player?.emoji || "🤠"}
      </span>}
    <Arrow className={receive ? "offer-flow-receive" : "offer-flow-give"} />
  </span>;
}

function StudyActionHeading({ action }) {
  const discard = action.kind === "discard";
  const amount = `${action.count} resource${action.count === 1 ? "" : "s"}`;
  const instruction = discard
    ? action.selecting ? `Discard ${amount}` : "Discarded"
    : action.kind === "dev-monopoly" ? "Pick a resource to claim" : `Pick ${amount}`;
  return (
    <header className="resource-drawer-heading study-action-heading">
      <h2 className="type-section">{instruction}</h2>
      {discard && action.selecting && <span aria-hidden="true"
        className="type-caption text-ink-hud-on-glass-muted tabular-nums">
        {action.cards.length} of {action.count}
      </span>}
    </header>
  );
}

function StudyBoard({ revision, firstRound, scenario }) {
  const root = useRef(null);
  const preset = useMemo(() => scenario === "trade" ? createTradePreset() : cloneSandboxPreset(scenario), [scenario]);
  const Match = useMemo(() => Client({ game: createSandboxGame(preset), numPlayers: preset.numPlayers, board: SandboxBoardShell, debug: false }), [preset]);
  useEffect(() => {
    if (scenario !== "trade") return;
    // Both layouts start with the same draft. Only the player confirms it.
    const board = root.current;
    let offered = false;
    const open = () => {
      if (!offered) {
        const pay = firstRound ? "Ore" : "Wood";
        const hand = [...board.querySelectorAll(`button[aria-label="Trade ${pay}"]`)].find(button => button.offsetWidth && !button.disabled);
        if (!hand) return;
        offered = true;
        if (firstRound) observer.disconnect();
        hand.click();
        return;
      }
      const sheep = board.querySelector('[data-bank-pick="Sheep"]:enabled');
      if (!sheep) return;
      observer.disconnect();
      sheep.click();
    };
    const observer = new MutationObserver(open);
    observer.observe(board, { subtree: true, childList: true, attributes: true, attributeFilter: ["aria-label", "disabled", "style"] });
    open();
    return () => observer.disconnect();
  }, [revision, firstRound, scenario]);
  return <div ref={root}><Match key={revision} playerID="0" viewerSeat="0" isViewportWall preset={preset} /></div>;
}

export function TradeStudy() {
  const [mounted, setMounted] = useState(false);
  const [layout, setLayout] = useState("rows");
  const [rates, setRates] = useState(null);
  const [resources, setResources] = useState("cards");
  const [compareResources, setCompareResources] = useState(false);
  const [scenario, setScenario] = useState("trade");
  const [rowCues, setRowCues] = useState("labels");
  const [tileHover, setTileHover] = useState(null);
  const [revision, setRevision] = useState(0);
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (RESOURCE_DISPLAY_OPTIONS.some(option => option.value === params.get("resources"))) {
      setCompareResources(true);
      setResources(params.get("resources"));
      const hover = params.get("hover");
      if (tileHoverOptions.some(option => option.value === hover)) setTileHover(hover);
      else if (params.has("finish")) setTileHover("still");
      const cues = params.get("cues");
      if (rowCueOptions.some(option => option.value === cues)) setRowCues(cues);
      const initialScenario = params.get("scenario");
      if (actionOptions.some(option => option.value === initialScenario)) setScenario(initialScenario);
      setRates("ports");
    } else if (rateOptions.some(option => option.value === params.get("rates"))) {
      setRates(params.get("rates"));
      setResources(DEFAULT_RESOURCE_DISPLAY);
    } else if (params.get("round") === "1") setLayout("icons");
    else if (params.get("layout") === "tray") setLayout("tray");
    setMounted(true);
  }, []);
  useEffect(() => {
    if (!compareResources) return;
    const url = new URL(window.location.href);
    url.searchParams.set("resources", resources);
    url.searchParams.delete("finish");
    if (tileHover) url.searchParams.set("hover", tileHover);
    if (rowCues !== "labels") url.searchParams.set("cues", rowCues);
    else url.searchParams.delete("cues");
    if (scenario !== "trade") url.searchParams.set("scenario", scenario);
    else url.searchParams.delete("scenario");
    if (url.href !== window.location.href) window.history.replaceState(window.history.state, "", url);
  }, [compareResources, resources, scenario, rowCues, tileHover]);
  const firstRound = firstLayouts.some(option => option.value === layout);
  const compareCues = compareResources && scenario === "trade";
  const visualCues = compareCues && rowCues === "visual";
  const compareHover = tileHover && scenario !== "discard";
  return (
    <main className="trade-study" data-first-round={firstRound || undefined} data-resource-comparison={compareResources || undefined} data-trade-cues={compareCues ? rowCues : undefined} data-tile-hover={compareHover ? tileHover : undefined}>
      <TradeStudyLayout.Provider value={layout}>
        <ResourceDrawerPreview.Provider value={{
          Drawer: firstRound ? StudyDrawer : undefined,
          Body: layout === "tray" ? OfferTray : undefined,
          TradeRowMarker: visualCues ? StudyTradeRowMarker : undefined,
          ActionHeading: compareResources ? StudyActionHeading : undefined,
          resourceDisplay: resources,
          onResourceDisplayChange: setResources,
        }}>
          <TradeRatePreview.Provider value={rates ?? "text"}>
            {mounted && <StudyBoard revision={revision} firstRound={firstRound} scenario={scenario} />}
          </TradeRatePreview.Provider>
        </ResourceDrawerPreview.Provider>
      </TradeStudyLayout.Provider>
      <div className="trade-study-controls" aria-label="Preview controls">
        {compareResources ? <>
          <Select aria-label="Action to preview" value={scenario} onChange={event => setScenario(event.target.value)}>
            {actionOptions.map(option => <option key={option.value} value={option.value}>{option.label}</option>)}
          </Select>
          {(scenario === "trade" || scenario === "discard") &&
            <SegmentedControl label="Resource display" density="compact" options={RESOURCE_DISPLAY_OPTIONS} value={resources} onValueChange={setResources} />}
        </> : rates
          ? <SegmentedControl label="Trade rate display" density="compact" options={rateOptions} value={rates} onValueChange={setRates} />
          : <SegmentedControl label="Trade layout" density="compact" options={firstRound ? firstLayouts : offerLayouts} value={layout} onValueChange={setLayout} />}
        <Button variant="secondary" size="sm" aria-label={`Reset ${scenario} example`} title={`Reset ${scenario} example`} onClick={() => setRevision(n => n + 1)}>
          <ArrowPathIcon className="h-4 w-4" aria-hidden="true" />
        </Button>
        {compareHover && <SegmentedControl label="Resource tile hover" density="compact" options={tileHoverOptions} value={tileHover} onValueChange={setTileHover} />}
        {compareCues && !tileHover && <SegmentedControl label="Trade row labels" density="compact" options={rowCueOptions} value={rowCues} onValueChange={setRowCues} />}
      </div>
    </main>
  );
}
