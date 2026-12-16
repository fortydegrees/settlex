"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { Client } from "boardgame.io/react";
import { ChatBubbleOvalLeftEllipsisIcon } from "@heroicons/react/20/solid";
import { Button } from "../../../ui/Button";
import { SegmentedControl } from "../../../ui/SegmentedControl";
import { ReactionLayoutContext, defaultPalette } from "../../game/reactions/AvatarReactions";
import { createReactionChannel } from "../../game/reactions/reactionChannel";
import { createSandboxGame } from "../sandbox/createSandboxGame";
import { SandboxBoardShell } from "../sandbox/SandboxBoardShell";
import { cloneSandboxPreset } from "../sandbox/presets";
import "./reactions.css";

const designs = [
  { value: "drawer", label: "Side" },
  { value: "hybrid", label: "Hybrid" },
  { value: "above", label: "Above" },
];
// Keep quick replies together on the row closest to the portrait.
const replies = ["👍", "👎", "🤝", "🙏"];
const palettes = {
  8:  { columns: 4, options: ["👀", "😂", "💀", "😠", ...replies] },
  10: defaultPalette,
  12: { columns: 4, options: ["👀", "😂", "💀", "👏", "🤔", "🫠", "😭", "😠", ...replies] },
};
const counts = Object.keys(palettes).map(value => ({ value, label: value }));

// Keep the same table, hand and profile menus mounted while comparing pickers.
const Table = React.memo(function Table({ fourPlayers, reactionChannel }) {
  const [table, setTable] = useState(null);
  useEffect(() => {
    const preset = cloneSandboxPreset(fourPlayers ? "trade-ready" : "pre-roll");
    preset.devScenarioState.gameSettings = { ...preset.devScenarioState.gameSettings, turnTimer: "off" };
    const Match = Client({ game: createSandboxGame(preset), board: SandboxBoardShell,
      numPlayers: preset.numPlayers, debug: false });
    setTable(<Match reactionChannel={reactionChannel} playerID="0" viewerSeat="0" isViewportWall preset={preset} />);
  }, [fourPlayers, reactionChannel]);
  return table;
});

export function ReactionStudy({ initialDesign, initialCount, fourPlayers }) {
  const [design, setDesign] = useState(designs.some(item => item.value === initialDesign) ? initialDesign : "above");
  const [count, setCount] = useState(counts.some(item => item.value === initialCount) ? initialCount : "10");
  const palette = palettes[count];
  const { options } = palette;
  const [channel] = useState(() => createReactionChannel("dev-sandbox"));
  const [request, setRequest] = useState(0);
  const nextReply = useRef(options.indexOf("👍"));
  const preview = useMemo(() => ({ design, palette, request }), [design, palette, request]);

  function compare(position, size) {
    setDesign(position);
    setCount(size);
    const url = new URL(window.location.href);
    url.searchParams.set("design", position);
    url.searchParams.set("count", size);
    window.history.replaceState(window.history.state, "", url);
    setRequest(value => value + 1);
  }
  return (
    <main className="reaction-study">
      <ReactionLayoutContext.Provider value={preview}>
        <Table fourPlayers={fourPlayers} reactionChannel={channel} />
      </ReactionLayoutContext.Provider>
      <div className="reaction-controls settlehex-ui-pane" role="group" aria-label="Reaction preview">
        <SegmentedControl label="Reaction layout" density="compact" value={design} options={designs}
          onValueChange={value => compare(value, count)} />
        <SegmentedControl label="Number of reactions" density="compact" value={count} options={counts}
          onValueChange={value => compare(design, value)} />
        <Button variant="ghost" size="sm" aria-label="Opponent" title="Preview an opponent reaction"
          onClick={() => channel.publish("1", options[nextReply.current++ % options.length])}>
          <ChatBubbleOvalLeftEllipsisIcon aria-hidden="true" className="h-5 w-5" /><span>Opponent</span>
        </Button>
      </div>
    </main>
  );
}
