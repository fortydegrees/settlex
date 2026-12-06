"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { Client } from "boardgame.io/react";
import { ArrowPathIcon } from "@heroicons/react/24/solid";
import { SegmentedControl } from "../../../ui/SegmentedControl";
import { Select } from "../../../ui/Select";
import { Button } from "../../../ui/Button";
import { DEFAULT_RESOURCE_DISPLAY, RESOURCE_DISPLAY_OPTIONS, ResourceDrawerPreview } from "../../game/hud/resourceDisplay";
import { createSandboxGame } from "../sandbox/createSandboxGame";
import { cloneSandboxPreset } from "../sandbox/presets";
import { SandboxBoardShell } from "../sandbox/SandboxBoardShell";
import "./tradeStudy.css";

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

const actionOptions = [
  { value: "trade", label: "Trade" }, { value: "discard", label: "Discard" },
  { value: "year-of-plenty", label: "Year of Plenty" }, { value: "monopoly", label: "Monopoly" },
];

function StudyBoard({ revision, scenario }) {
  const root = useRef(null);
  const preset = useMemo(() => scenario === "trade" ? createTradePreset() : cloneSandboxPreset(scenario), [scenario]);
  const Match = useMemo(() => Client({ game: createSandboxGame(preset), numPlayers: preset.numPlayers, board: SandboxBoardShell, debug: false }), [preset]);
  useEffect(() => {
    if (scenario !== "trade") return;
    // Seed an editable draft through the real hand and bank controls.
    const board = root.current;
    let offered = false;
    const open = () => {
      if (!offered) {
        const hand = [...board.querySelectorAll(`button[aria-label="Trade Wood"]`)].find(button => button.offsetWidth && !button.disabled);
        if (!hand) return;
        offered = true;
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
  }, [revision, scenario]);
  return <div ref={root}><Match key={revision} playerID="0" viewerSeat="0" isViewportWall preset={preset} /></div>;
}

export function TradeStudy() {
  const [mounted, setMounted] = useState(false);
  const [resources, setResources] = useState(DEFAULT_RESOURCE_DISPLAY);
  const [scenario, setScenario] = useState("trade");
  const [revision, setRevision] = useState(0);
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (RESOURCE_DISPLAY_OPTIONS.some(option => option.value === params.get("resources"))) setResources(params.get("resources"));
    if (actionOptions.some(option => option.value === params.get("scenario"))) setScenario(params.get("scenario"));
    setMounted(true);
  }, []);
  useEffect(() => {
    if (!mounted) return;
    const url = new URL(window.location.href);
    url.searchParams.set("resources", resources);
    if (scenario !== "trade") url.searchParams.set("scenario", scenario);
    else url.searchParams.delete("scenario");
    if (url.href !== window.location.href) window.history.replaceState(window.history.state, "", url);
  }, [mounted, resources, scenario]);
  return (
    <main className="trade-study">
      <ResourceDrawerPreview.Provider value={{ resourceDisplay: resources, onResourceDisplayChange: setResources }}>
        {mounted && <StudyBoard revision={revision} scenario={scenario} />}
      </ResourceDrawerPreview.Provider>
      <div className="trade-study-controls" aria-label="Preview controls">
        <Select aria-label="Action to preview" value={scenario} onChange={event => setScenario(event.target.value)}>
          {actionOptions.map(option => <option key={option.value} value={option.value}>{option.label}</option>)}
        </Select>
        {(scenario === "trade" || scenario === "discard") &&
          <SegmentedControl label="Resource display" density="compact" options={RESOURCE_DISPLAY_OPTIONS} value={resources} onValueChange={setResources} />}
        <Button variant="secondary" size="sm" aria-label={`Reset ${scenario} example`} onClick={() => setRevision(n => n + 1)}>
          <ArrowPathIcon className="h-4 w-4" aria-hidden="true" />
        </Button>
      </div>
    </main>
  );
}
