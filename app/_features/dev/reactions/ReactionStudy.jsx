"use client";

import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Client } from "boardgame.io/react";
import { ChatBubbleOvalLeftEllipsisIcon } from "@heroicons/react/20/solid";
import { Button } from "../../../ui/Button";
import { Presence } from "../../../ui/Presence";
import { SegmentedControl } from "../../../ui/SegmentedControl";
import { PlayerAvatarEmoji } from "../../account/PlayerAvatarEmoji";
import { createSandboxGame } from "../sandbox/createSandboxGame";
import { SandboxBoardShell } from "../sandbox/SandboxBoardShell";
import { cloneSandboxPreset } from "../sandbox/presets";
import "./reactions.css";

const designs = [
  { value: "drawer", label: "Side" },
  { value: "hybrid", label: "Hybrid" },
  { value: "above", label: "Above" },
];
const labels = {
  "👀": "Eyes", "😂": "Laugh", "💀": "Skull", "👏": "Applause",
  "🤔": "Thinking", "🫠": "Melt", "😭": "Cry", "😠": "Angry",
  "👍": "Thumbs up", "👎": "Thumbs down", "🤝": "Handshake", "🙏": "Please",
};
// Keep quick replies together on the row closest to the portrait.
const replies = ["👍", "👎", "🤝", "🙏"];
const palettes = {
  8:  { columns: 4, options: ["👀", "😂", "💀", "😠", ...replies] },
  10: { columns: 5, options: ["👀", "😂", "💀", "😭", "😠", ...replies, "👏"] },
  12: { columns: 4, options: ["👀", "😂", "💀", "👏", "🤔", "🫠", "😭", "😠", ...replies] },
};
const counts = Object.keys(palettes).map(value => ({ value, label: value }));
const ownPortrait = ".player-action-hand .settlehex-hud-avatar, .mobile-player-avatar";
const opponentPortrait = "[data-opponent-count] .settlehex-hud-avatar";

// Keep the same table, hand and profile menus mounted while comparing pickers.
const Table = React.memo(function Table({ fourPlayers }) {
  const [table, setTable] = useState(null);
  useEffect(() => {
    const preset = cloneSandboxPreset(fourPlayers ? "trade-ready" : "pre-roll");
    preset.devScenarioState.gameSettings = { ...preset.devScenarioState.gameSettings, turnTimer: "off" };
    const Match = Client({ game: createSandboxGame(preset), board: SandboxBoardShell,
      numPlayers: preset.numPlayers, debug: false });
    setTable(<Match playerID="0" viewerSeat="0" isViewportWall preset={preset} />);
  }, [fourPlayers]);
  return table;
});

// Anchor to the current hand, including changes in width as cards come and go.
// Only measure while showing a picker or a reaction. Neither affects HUD layout.
function usePortrait(selector, active) {
  const [rect, setRect] = useState(null);
  useLayoutEffect(() => {
    if (!active) return;
    const measure = () => {
      const avatar = document.querySelector(selector);
      if (!avatar) return;
      // Only the local picker and its preview make room for ports. An incoming
      // reaction stays anchored to its speaker as the board moves behind it.
      const ports = selector === ownPortrait
        ? Array.from(document.querySelectorAll(".portMarker"), port => port.getBoundingClientRect())
        : [];
      setRect({ ...avatar.getBoundingClientRect().toJSON(), host: avatar.parentElement, ports });
    };
    const observer = new ResizeObserver(measure);
    const hand = document.querySelector(".player-action-hand, .mobile-player-inventory");
    if (hand) observer.observe(hand);
    observer.observe(document.documentElement);
    measure();
    return () => observer.disconnect();
  }, [selector, active]);
  return rect;
}

const bubbleSize = 54;
const clamp = (value, min, max) => Math.max(min, Math.min(value, max));

// Keep the tail aimed at the portrait even if a port displaces the glass.
function speechPlacement(box, top, width, height) {
  const centre = box.left + box.width / 2;
  const ideal = centre - width / 2;
  const gap = 5;
  const port = box.ports?.find(rect => rect.top < top + height + gap && rect.bottom > top - gap &&
    rect.left < ideal + width + gap && rect.right > ideal - gap);
  let left = ideal;
  if (port) {
    const before = port.left - gap - width;
    const after = port.right + gap;
    left = Math.abs(before - ideal) <= Math.abs(after - ideal) ? before : after;
  }
  // Keep the tail over the portrait even when the port is dead centre.
  left = clamp(left, box.left + 20 - width, box.right - 20);
  left = clamp(left, 8, window.innerWidth - width - 8);
  return { left, stem: centre - left };
}

function trayPlacement(design, box, { columns, options }) {
  const rows = options.length / columns;
  const grid = { "--columns": columns };
  const width = columns * 44 + 16;
  const mobile = window.innerWidth < 640;
  // Narrow the spacing a little before giving up the side position.
  const sideWidth = Math.min(width, box.left - 64);
  if (!mobile && design !== "above" && sideWidth >= columns * 36 + 16) {
    return { shape: "drawer", style: { ...grid, width: sideWidth + 16, height: rows * 36 + 8 } };
  }
  // Leave breathing room for the points badge, or the trade control on phones.
  const height = rows * (mobile ? 44 : 36) + 12;
  const top = box.top - (mobile ? 68 : 26) - height;
  const { left, stem } = speechPlacement(box, top, width, height);
  return { shape: "above", stem, style: { ...grid, width, height, top, left, "--stem": `${stem}px` } };
}

// One silhouette for the frost and its outline. Rotating just this layer keeps
// the emoji upright and avoids a border cutting across the base of the tail.
function SpeechGlass({ width, height, stem, direction = "down" }) {
  const radius = Math.min(22, width / 2 - 10);
  const base = clamp(stem, radius + 10, width - radius - 10);
  const tip = clamp(stem, base - 10, base + 10);
  const end = height + (width > bubbleSize ? 12 : 9);
  const corner = `a ${radius} ${radius} 0 0 1`;
  const path = [
    `M ${radius} 0 H ${width - radius} ${corner} ${radius} ${radius}`,
    `V ${height - radius} ${corner} ${-radius} ${radius} H ${base + 10}`,
    `C ${base + 5} ${height} ${tip + 3} ${end} ${tip} ${end}`,
    `S ${base - 5} ${height} ${base - 10} ${height}`,
    `H ${radius} ${corner} ${-radius} ${-radius} V ${radius} ${corner} ${radius} ${-radius} Z`,
  ].join(" ");
  return (
    <span className="reaction-glass" data-tail={direction} aria-hidden="true">
      <span style={{ clipPath: `path("${path}")` }} />
      <svg width={width} height={height} overflow="visible">
        <path d={path} fill="none" stroke="var(--settlehex-ui-surface-pane)" strokeWidth="1.25" />
      </svg>
    </span>
  );
}

function Picker({ box, placement, options, open, onPick, onEnter, onLeave, keyboard }) {
  if (!placement) return null;
  const { shape, stem, style } = placement;
  const tray = (
    <Presence show={open} className="reaction-tray" data-shape={shape} style={style}
      onPointerEnter={onEnter} onPointerLeave={onLeave} role="group" aria-label="Choose a reaction">
      {shape === "above" && <SpeechGlass width={style.width} height={style.height} stem={stem} />}
      {options.map((symbol, i) => (
        <button key={symbol} type="button" aria-label={`React with ${labels[symbol]}`} autoFocus={keyboard && !i}
          className="reaction-option settlehex-ui-focus settlehex-ui-motion-feedback rounded-pill"
          onClick={() => onPick(symbol)}>
          <span aria-hidden="true" className="settlehex-ui-emoji-option"><PlayerAvatarEmoji emoji={symbol} /></span>
        </button>
      ))}
    </Presence>
  );
  // The real portrait sits over the moving edge of the drawer.
  return shape === "drawer" ? createPortal(tray, box.host) : tray;
}

function Bubble({ box, symbol, side, opponent = false }) {
  if (!box) return null;
  const above = box.top - bubbleSize - (window.innerWidth < 640 ? 68 : 18);
  // Leave room for the top-left settings buttons on a full table.
  const alongside = Math.max(opponent && box.left < 255 ? 72 : 0, box.top + (box.height - bubbleSize) / 2);
  const top = side ? alongside : opponent ? box.bottom + 18 : above;
  const { left, stem } = side ? { left: box.left - bubbleSize - 18, stem: bubbleSize / 2 }
    : speechPlacement(box, top, bubbleSize, bubbleSize);
  const direction = side ? "right" : opponent ? "up" : "down";
  return (
    <Presence show={Boolean(symbol)} className="reaction-bubble" role="status" data-tail={direction}
      style={{ left, top, width: bubbleSize, height: bubbleSize }}>
      <SpeechGlass width={bubbleSize} height={bubbleSize} stem={stem} direction={direction} />
      <span className="sr-only">{opponent ? "Opponent" : "You"} reacted {symbol}</span>
      <span key={symbol} className="settlehex-ui-emoji-option settlehex-ui-motion-arrive"><PlayerAvatarEmoji emoji={symbol} /></span>
    </Presence>
  );
}

function useReaction() {
  const [symbol, setSymbol] = useState(null);
  const timer = useRef();
  useEffect(() => () => clearTimeout(timer.current), []);
  return [symbol, (next) => {
    clearTimeout(timer.current);
    setSymbol(next);
    if (next) timer.current = setTimeout(() => setSymbol(null), 3500);
  }];
}

export function ReactionStudy({ initialDesign, initialCount, fourPlayers }) {
  const [design, setDesign] = useState(designs.some(item => item.value === initialDesign) ? initialDesign : "above");
  const [count, setCount] = useState(counts.some(item => item.value === initialCount) ? initialCount : "10");
  const palette = palettes[count];
  const { options } = palette;
  const [mode, setMode] = useState(null);
  const [mine, react] = useReaction();
  const [theirs, receive] = useReaction();
  const nextReply = useRef(options.indexOf("👍"));
  const timer = useRef();
  const box = usePortrait(ownPortrait, Boolean(mode || mine));
  const opponent = usePortrait(opponentPortrait, Boolean(theirs));
  const placement = useMemo(() => box && trayPlacement(design, box, palette), [box, design, palette]);

  function close() {
    clearTimeout(timer.current);
    setMode(null);
  }
  function open(source) {
    clearTimeout(timer.current);
    react(null);
    setMode(source);
  }
  function leave() {
    clearTimeout(timer.current);
    if (mode === "hover") timer.current = setTimeout(close, 180);
  }
  function enter(event) {
    if (event.pointerType !== "mouse" || event.buttons) return;
    const portrait = event.target.closest(ownPortrait);
    if (!portrait || portrait.contains(event.relatedTarget) || portrait.querySelector('[aria-expanded="true"]')) return;
    clearTimeout(timer.current);
    if (mode && mode !== "keyboard") setMode("hover");
    else if (mode === "keyboard") return;
    else timer.current = setTimeout(() => open("hover"), 150);
  }
  function compare(position, size) {
    setDesign(position);
    setCount(size);
    const url = new URL(window.location.href);
    url.searchParams.set("design", position);
    url.searchParams.set("count", size);
    window.history.replaceState(window.history.state, "", url);
    open("preview");
  }
  useEffect(() => {
    const dismiss = () => {
      clearTimeout(timer.current);
      setMode(null);
    };
    window.addEventListener("blur", dismiss);
    return () => {
      clearTimeout(timer.current);
      window.removeEventListener("blur", dismiss);
    };
  }, []);

  // Let the pointer travel slowly across the gap. An invisible hit area here
  // would steal clicks on the board, chat or build controls underneath it.
  useEffect(() => {
    if (mode !== "hover" || placement?.shape !== "above") return;
    const { style } = placement;
    function cross(event) {
      if (event.target.closest(ownPortrait) || event.target.closest(".reaction-tray")) return;
      const { clientX: x, clientY: y } = event;
      const between = x >= Math.min(style.left, box.left) && x <= Math.max(style.left + style.width, box.right) &&
        y >= style.top + style.height && y <= box.top;
      if (between) {
        clearTimeout(timer.current);
        timer.current = setTimeout(close, 520);
      }
    }
    window.addEventListener("pointermove", cross);
    return () => window.removeEventListener("pointermove", cross);
  }, [mode, box, placement]);

  useEffect(() => {
    if (!mode) return;
    const escape = event => {
      if (event.key !== "Escape") return;
      event.preventDefault();
      if (mode === "keyboard") document.querySelector(ownPortrait)?.querySelector("button")?.focus();
      close();
    };
    window.addEventListener("keydown", escape, true);
    return () => window.removeEventListener("keydown", escape, true);
  }, [mode]);

  return (
    <main className="reaction-study" onPointerOver={enter}
      onPointerOut={event => {
        const portrait = event.target.closest(ownPortrait);
        if (portrait && !portrait.contains(event.relatedTarget)) leave();
      }}
      onPointerDownCapture={event => {
        if (!event.target.closest(".reaction-tray") && !event.target.closest(ownPortrait)) close();
      }}
      onClickCapture={event => {
        const portrait = event.target.closest(ownPortrait);
        if (!portrait) return;
        const tap = event.nativeEvent.pointerType === "touch" || portrait.matches(".mobile-player-avatar");
        if (tap && mode !== "tap") {
          event.stopPropagation();
          open("tap");
        } else close(); // Keep the normal profile click, or a second tap.
      }}
      onKeyDownCapture={event => {
        if (event.key === "ArrowUp" && event.target.closest(ownPortrait)) {
          event.preventDefault();
          open("keyboard");
        }
      }}>
      <Table fourPlayers={fourPlayers} />
      {/* Load the same artwork before the first hover, including the less common sheets. */}
      <span aria-hidden="true" className="sr-only">{Object.keys(labels).map(symbol =>
        <PlayerAvatarEmoji key={symbol} emoji={symbol} />)}</span>
      <div className="reaction-controls settlehex-ui-pane" role="group" aria-label="Reaction preview">
        <SegmentedControl label="Reaction layout" density="compact" value={design} options={designs}
          onValueChange={value => compare(value, count)} />
        <SegmentedControl label="Number of reactions" density="compact" value={count} options={counts}
          onValueChange={value => compare(design, value)} />
        <Button variant="ghost" size="sm" aria-label="Opponent" title="Preview an opponent reaction"
          onClick={() => receive(options[nextReply.current++ % options.length])}>
          <ChatBubbleOvalLeftEllipsisIcon aria-hidden="true" className="h-5 w-5" /><span>Opponent</span>
        </Button>
      </div>
      <Picker key={design + count} placement={placement} box={box} options={options}
        open={Boolean(mode)} keyboard={mode === "keyboard"}
        onEnter={event => { if (event.pointerType === "mouse" && mode !== "keyboard") open("hover"); }}
        onLeave={leave} onPick={symbol => {
          if (mode === "keyboard") document.querySelector(ownPortrait)?.querySelector("button")?.focus();
          close();
          react(symbol);
        }} />
      <Bubble box={box} symbol={mine} side={design === "drawer" && placement?.shape === "drawer"} />
      <Bubble box={opponent} symbol={theirs} side={design === "drawer" && opponent?.left >= 86} opponent />
    </main>
  );
}
