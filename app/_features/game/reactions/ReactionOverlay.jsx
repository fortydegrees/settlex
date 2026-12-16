import React, { useLayoutEffect, useState } from "react";
import { createPortal } from "react-dom";
import { Presence } from "../../../ui/Presence";
import { PlayerAvatarEmoji } from "../../account/PlayerAvatarEmoji";
import "./reactions.css";

const labels = {
  "👀": "Eyes", "😂": "Laugh", "💀": "Skull", "👏": "Applause",
  "🤔": "Thinking", "🫠": "Melt", "😭": "Cry", "😠": "Angry",
  "👍": "Thumbs up", "👎": "Thumbs down", "🤝": "Handshake", "🙏": "Please",
};

// Measure only while visible. A portrait may move as the hand changes width,
// or scroll with the row of opponents on a phone.
export function usePortrait(anchor, active, local) {
  const [rect, setRect] = useState(null);
  useLayoutEffect(() => {
    const avatar = anchor.current?.parentElement;
    const layer = avatar?.closest(".settlehex-game-screen");
    if (!active || !layer) return;
    const hand = avatar.closest(".player-action-hand, .mobile-player-inventory");
    const phone = local && avatar.matches(".mobile-player-avatar");
    const measure = () => {
      // An opponent stays centred even if a port moves behind their bubble.
      const ports = local
        ? Array.from(layer.querySelectorAll(".portMarker"), port => port.getBoundingClientRect())
        : [];
      // Use the stationary wrapper while a phone drawer slides into place.
      const drawer = phone && hand?.querySelector('.resource-action-slide[data-open="true"]')?.parentElement;
      const rect = avatar.getBoundingClientRect();
      const above = drawer ? drawer.getBoundingClientRect().top - 18 : rect.top - (phone ? 68 : 0);
      setRect({
        ...rect.toJSON(), host: avatar.parentElement, layer, ports, above, phone,
        bottomSeat: Boolean(avatar.closest("[data-neutral-viewer-bottom-player]")),
      });
    };
    const observer = new ResizeObserver(measure);
    if (hand) observer.observe(hand);
    const drawers = phone && hand ? new MutationObserver(records => {
      if (records.some(({ target }) => target === hand || target.matches(".resource-action-slide"))) measure();
    }) : null;
    drawers?.observe(hand, { childList: true, subtree: true, attributeFilter: ["data-open"] });
    observer.observe(avatar);
    observer.observe(layer);
    layer.addEventListener("scroll", measure, true);
    measure();
    return () => {
      observer.disconnect();
      drawers?.disconnect();
      layer.removeEventListener("scroll", measure, true);
    };
  }, [anchor, active, local]);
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

export function trayPlacement(design, box, { columns, options }) {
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
  const top = Math.max(8, box.above - (box.phone ? 0 : 26) - height);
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

// ArrowUp can switch an already-open hover tray to keyboard navigation.
const focusOption = button => button?.focus();

export function Picker({ box, placement, options, open, onPick, onEnter, onLeave, keyboard }) {
  if (!placement) return null;
  const { shape, stem, style } = placement;
  const tray = (
    <Presence show={open} className="reaction-tray" data-shape={shape} style={style}
      data-player-chat="" data-allow-interaction="true" onPointerEnter={onEnter} onPointerLeave={onLeave} role="group" aria-label="Choose a reaction">
      {shape === "above" && <SpeechGlass width={style.width} height={style.height} stem={stem} />}
      {options.map((symbol, i) => (
        <button key={symbol} type="button" aria-label={`React with ${labels[symbol]}`} ref={keyboard && !i ? focusOption : null}
          className="reaction-option settlehex-ui-focus settlehex-ui-motion-feedback rounded-pill"
          onClick={() => onPick(symbol)}>
          <span aria-hidden="true" className="settlehex-ui-emoji-option"><PlayerAvatarEmoji emoji={symbol} /></span>
        </button>
      ))}
    </Presence>
  );
  // The real portrait sits over the moving edge of the drawer.
  return createPortal(tray, shape === "drawer" ? box.host : box.layer);
}

export function Bubble({ box, symbol, side, speaker = "You", opponent = false }) {
  if (!box) return null;
  const above = Math.max(8, box.above - bubbleSize - (box.phone ? 0 : 18));
  // Leave room for the top-left settings buttons on a full table.
  const alongside = Math.max(opponent && box.left < 255 ? 72 : 0, box.top + (box.height - bubbleSize) / 2);
  const below = opponent && !box.bottomSeat;
  const top = side ? alongside : below ? box.bottom + 18 : above;
  const { left, stem } = side ? { left: box.left - bubbleSize - 18, stem: bubbleSize / 2 }
    : speechPlacement(box, top, bubbleSize, bubbleSize);
  const direction = side ? "right" : below ? "up" : "down";
  return createPortal(
    <Presence show={Boolean(symbol)} className="reaction-bubble" role="status" data-tail={direction}
      style={{ left, top, width: bubbleSize, height: bubbleSize }}>
      <SpeechGlass width={bubbleSize} height={bubbleSize} stem={stem} direction={direction} />
      <span className="sr-only">{speaker} reacted {symbol}</span>
      <span key={symbol} className="settlehex-ui-emoji-option settlehex-ui-motion-arrive"><PlayerAvatarEmoji emoji={symbol} /></span>
    </Presence>, box.layer
  );
}
