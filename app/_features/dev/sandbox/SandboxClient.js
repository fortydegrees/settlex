"use client";

import { useEffect, useMemo, useState } from "react";
import { Client } from "boardgame.io/react";
import { createSandboxGame } from "./createSandboxGame";
import { SandboxBoardShell } from "./SandboxBoardShell";
import { Button } from "../../../ui/Button";
import {
  SANDBOX_PRESETS,
  cloneSandboxPreset,
  coerceViewerSeat
} from "./presets";

export function SandboxClient() {
  const [isMounted, setIsMounted] = useState(false);
  const [selectedPresetId, setSelectedPresetId] = useState(SANDBOX_PRESETS[0].id);
  const [viewerSeat, setViewerSeat] = useState(
    SANDBOX_PRESETS[0].defaultViewerSeat
  );
  const [resetVersion, setResetVersion] = useState(0);
  const [isPanelCollapsed, setIsPanelCollapsed] = useState(false);
  const [boardMomentumEnabled, setBoardMomentumEnabled] = useState(true);
  const [isViewportWall, setIsViewportWall] = useState(false);
  const preset = useMemo(
    () => cloneSandboxPreset(selectedPresetId),
    [selectedPresetId]
  );
  const resolvedViewerSeat = coerceViewerSeat(preset, viewerSeat);

  useEffect(() => {
    if (typeof window !== "undefined") {
      const searchParams = new URLSearchParams(window.location.search);
      setBoardMomentumEnabled(searchParams.get("momentum") !== "0");
      const linkedPreset = searchParams.get("preset");
      if (SANDBOX_PRESETS.some(({ id }) => id === linkedPreset)) setSelectedPresetId(linkedPreset);
      const nextIsViewportWall = searchParams.get("viewportWall") === "1";
      setIsViewportWall(nextIsViewportWall);
      setIsPanelCollapsed(nextIsViewportWall || linkedPreset?.startsWith("production-eight") === true);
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
    <>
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
      <SandboxMatch
        key={`${preset.id}:${resetVersion}`}
        playerID={resolvedViewerSeat}
        preset={preset}
        presets={SANDBOX_PRESETS}
        viewerSeat={resolvedViewerSeat}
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
    </>
  );
}
