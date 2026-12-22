"use client";

import { useEffect, useMemo, useState } from "react";
import { Client } from "boardgame.io/react";
import { createSandboxGame } from "./createSandboxGame";
import { studyHand } from "./duelHandStudy";
import { SandboxBoardShell } from "./SandboxBoardShell";
import { DEFAULT_DICE_PROMPT, DicePromptContext } from "../../game/hud/RollReadyPair";
import { RESOURCE_DISPLAY_OPTIONS, ResourceDrawerPreview } from "../../game/hud/resourceDisplay";
import { SegmentedControl } from "../../../ui/SegmentedControl";
import { Button } from "../../../ui/Button";
import {
  SANDBOX_PRESETS,
  cloneSandboxPreset,
  coerceViewerSeat
} from "./presets";

const DICE_PROMPT_OPTIONS = [
  { value: "glide", label: "Glide" },
  { value: "pulse", label: "Glow" },
  { value: "glow-and-pulse", label: "Glow + pulse" },
  { value: "pulse-only", label: "Pulse only" }
];

export function SandboxClient() {
  const [diceCue, setDiceCue] = useState(null);
  const [resourceDisplay, setResourceDisplay] = useState(null);
  const [firstSeatName, setFirstSeatName] = useState(null);
  const [isMounted, setIsMounted] = useState(false);
  const [selectedPresetId, setSelectedPresetId] = useState(SANDBOX_PRESETS[0].id);
  const [viewerSeat, setViewerSeat] = useState(
    SANDBOX_PRESETS[0].defaultViewerSeat
  );
  const [resetVersion, setResetVersion] = useState(0);
  const [isPanelCollapsed, setIsPanelCollapsed] = useState(false);
  const [boardMomentumEnabled, setBoardMomentumEnabled] = useState(true);
  const [isViewportWall, setIsViewportWall] = useState(false);
  const [handCount, setHandCount] = useState(null);
  const preset = useMemo(() => {
    const next = cloneSandboxPreset(selectedPresetId);
    if (handCount && next.id === "duel-full-hand") {
      const player = next.devScenarioState.core.playerStateById["0"];
      player.devCards = studyHand(player.devCards, handCount);
    }
    return next;
  }, [selectedPresetId, handCount]);
  const resolvedViewerSeat = coerceViewerSeat(preset, viewerSeat);

  useEffect(() => {
    if (typeof window !== "undefined") {
      const searchParams = new URLSearchParams(window.location.search);
      setBoardMomentumEnabled(searchParams.get("momentum") !== "0");
      const cue = searchParams.get("diceCue");
      if (DICE_PROMPT_OPTIONS.some(option => option.value === cue)) setDiceCue(cue);
      const display = searchParams.get("resources");
      if (RESOURCE_DISPLAY_OPTIONS.some(option => option.value === display)) setResourceDisplay(display);
      setHandCount(searchParams.get("count"));
      const linkedPreset = searchParams.get("preset");
      if (SANDBOX_PRESETS.some(({ id }) => id === linkedPreset)) setSelectedPresetId(linkedPreset);
      const linkedSeat = searchParams.get("viewerSeat");
      if (linkedSeat !== null) setViewerSeat(linkedSeat);
      setFirstSeatName(searchParams.get("seat0Name")?.trim() || null);
      const nextIsViewportWall = searchParams.get("viewportWall") === "1";
      setIsViewportWall(nextIsViewportWall);
      setIsPanelCollapsed(nextIsViewportWall || linkedPreset === "final-road" || linkedPreset?.startsWith("production-eight") === true);
    }
    setIsMounted(true);
  }, []);

  useEffect(() => {
    setViewerSeat((currentSeat) => coerceViewerSeat(preset, currentSeat));
  }, [preset]);

  const SandboxMatch = useMemo(
    () =>
      Client({
        game: createSandboxGame(preset),
        numPlayers: preset.numPlayers,
        board: SandboxBoardShell,
        debug: false
      }),
    [preset]
  );

  if (!isMounted) {
    return null;
  }

  return (
    <DicePromptContext.Provider value={diceCue ?? DEFAULT_DICE_PROMPT}>
      {diceCue && (
        <div className="fixed left-4 top-16 z-50">
          <SegmentedControl label="Roll-ready dice effect" density="compact" options={DICE_PROMPT_OPTIONS}
            value={diceCue} onValueChange={setDiceCue} />
        </div>
      )}
      {preset.id === "port-claim" && (
        <div className="fixed right-4 top-28 z-50 sm:top-32" data-allow-interaction="true">
          <Button
            variant="utility"
            size="sm"
            onClick={() => {
              setViewerSeat(preset.defaultViewerSeat);
              setResetVersion((version) => version + 1);
            }}
          >
            Replay port claim
          </Button>
        </div>
      )}
      <ResourceDrawerPreview.Provider value={resourceDisplay && { resourceDisplay, onResourceDisplayChange: setResourceDisplay }}>
        <SandboxMatch
          key={`${preset.id}:${resetVersion}`}
          playerID={resolvedViewerSeat}
          preset={preset}
          presets={SANDBOX_PRESETS}
          viewerSeat={resolvedViewerSeat}
          firstSeatName={firstSeatName}
          isViewportWall={isViewportWall}
          boardMomentumEnabled={boardMomentumEnabled}
          isPanelCollapsed={isPanelCollapsed}
          onPresetChange={setSelectedPresetId}
          onViewerSeatChange={setViewerSeat}
          onReset={() => setResetVersion((currentVersion) => currentVersion + 1)}
          onTogglePanelCollapsed={() =>
            setIsPanelCollapsed((currentCollapsed) => !currentCollapsed)
          }
        />
      </ResourceDrawerPreview.Provider>
    </DicePromptContext.Provider>
  );
}
