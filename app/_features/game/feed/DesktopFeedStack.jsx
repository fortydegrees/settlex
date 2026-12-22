import React, { useContext, useLayoutEffect, useMemo, useRef, useState } from "react";
import { ChatBubbleLeftIcon, ListBulletIcon, MinusIcon } from "@heroicons/react/24/outline";
import { Tooltip, TooltipProvider } from "../../../ui/Tooltip";
import useWindowSize from "../../../../lib/client/useWindowSize";
import { ChatMuteContext } from "./PlayerChatMenu";
import { buildChatEntries } from "./chatMessages";
import { META_PANEL_FRAME_CLASS_NAME } from "./metaPanelChrome";
import { readLeftMetaRailDesktopPrefs, writeLeftMetaRailDesktopPrefs } from "./leftMetaRailPreferences";
import { desktopFeedLayout, desktopFeedWidth, desktopFeedWidths, resizeDesktopFeed, toggleDesktopFeed } from "./desktopFeedLayout";

function FeedFrame({ panel, open, top, width, height, unread, onToggle }) {
  const [ignoreHover, setIgnoreHover] = useState(false);
  // Keep the reading height while folding. On reopen the transcript needs
  // its full height before its layout effect locates the current move.
  const [foldedHeight, setFoldedHeight] = useState(height);
  const bodyHeight = open ? height : foldedHeight;
  const Icon = panel.id === "log" ? ListBulletIcon : ChatBubbleLeftIcon;
  const id = `desktop-meta-panel-${panel.id}`;
  return (
    <section
      className="settlehex-ui-feed-frame settlehex-ui-motion-layout pointer-events-auto absolute left-0"
      style={{ top, height }}
      aria-label={panel.label}
      data-meta-feed-frame={panel.id}
      data-meta-feed-frame-state={open ? "open" : "minimized"}
      data-allow-interaction="true"
    >
      {/* Only the transcript may scroll. overflow:hidden also lets a row's
          scrollIntoView move the toggle out of the frame during a fold. */}
      <div className={`${META_PANEL_FRAME_CLASS_NAME} !overflow-clip`}>
        <Tooltip label={panel.disabled ? "No chat recorded" : panel.id === "log" ? "Game log" : "Chat"}
          side="right" disabled={open || ignoreHover}>
          <button
            type="button"
            className="settlehex-ui-feed-toggle settlehex-ui-focus settlehex-ui-focus-inset"
            aria-label={open ? `Minimize ${panel.label}` : panel.label}
            aria-disabled={panel.disabled || undefined}
            aria-expanded={open}
            aria-controls={id}
            aria-describedby={unread ? "desktop-chat-unread" : undefined}
            data-meta-feed-toggle={panel.id}
            data-meta-feed-minimize={open ? panel.id : undefined}
            data-meta-sidebar-button={!open ? panel.id : undefined}
            data-ignore-hover={ignoreHover || undefined}
            onPointerLeave={() => setIgnoreHover(false)}
            onClick={(event) => {
              if (panel.disabled) return;
              if (open) setFoldedHeight(height);
              // The button stays underneath the pointer as the panel folds.
              setIgnoreHover(event.detail > 0);
              onToggle(panel.id);
            }}
          >
            {open ? (
              <span className="settlehex-ui-feed-strip">
                <MinusIcon aria-hidden="true" className="h-5 w-5" strokeWidth={2.5} />
              </span>
            ) : (
              <Icon aria-hidden="true" className="h-6 w-6" strokeWidth={2} />
            )}
            {!open && unread && <span className="settlehex-ui-feed-unread">
              <span className="sr-only" id="desktop-chat-unread">Unread messages</span>
            </span>}
          </button>
        </Tooltip>
        <div
          id={id}
          style={{ width: width - 2, height: `calc(${bodyHeight - 2}px - var(--feed-header-height, 0px))` }}
          className="settlehex-ui-motion-presence relative flex-none"
          data-open={String(open)}
          data-meta-feed-panel={panel.id}
          inert={open ? undefined : true}
          aria-hidden={open ? undefined : true}
        >
          {!panel.disabled && panel.renderDesktop(open)}
        </div>
      </div>
    </section>
  );
}

const resizeLabels = {
  width: "Resize game log and chat width",
  split: "Resize game log and chat",
  log: "Resize game log",
  chat: "Resize chat",
};

function ResizeEdge({ edge, resize, onPreview, onCommit, hudScale }) {
  const drag = useRef(null);
  const across = edge.id === "width";
  const coordinate = (event) => across ? event.clientX : event.clientY;
  useLayoutEffect(() => () => {
    if (drag.current?.frame != null) cancelAnimationFrame(drag.current.frame);
  }, []);
  const finish = (event) => {
    const start = drag.current;
    if (!start || start.pointer !== event.pointerId) return;
    if (start.frame != null) cancelAnimationFrame(start.frame);
    drag.current = null;
    onPreview(null);
    // A quick release can beat the pending frame. Save the last position
    // once, and leave automatic sizing alone when the drag returns home.
    if (start.current !== start.initial && event.type !== "pointercancel") {
      onCommit(start.resize(start.current));
    }
  };
  return (
    <div
      className="settlehex-ui-feed-edge settlehex-ui-focus pointer-events-auto absolute touch-none select-none"
      style={{ top: edge.top, height: edge.height }}
      role="separator"
      aria-orientation={across ? "vertical" : "horizontal"}
      aria-label={resizeLabels[edge.id]}
      aria-valuenow={edge.value}
      aria-valuemin={edge.min}
      aria-valuemax={edge.max}
      aria-valuetext={`${edge.value} pixels`}
      aria-controls={across || edge.id === "split" ? "desktop-meta-panel-log desktop-meta-panel-chat" : `desktop-meta-panel-${edge.id}`}
      tabIndex={0}
      onPointerDown={(event) => {
        if (event.button !== 0 || drag.current) return;
        event.preventDefault();
        event.currentTarget.setPointerCapture(event.pointerId);
        drag.current = {
          pointer: event.pointerId, position: coordinate(event), resize, initial: edge.value, current: edge.value,
        };
      }}
      onPointerMove={(event) => {
        const start = drag.current;
        if (!start || start.pointer !== event.pointerId) return;
        const delta = (coordinate(event) - start.position) / hudScale;
        if (start.current === start.initial && Math.abs(delta) < 2) return;
        const value = Math.min(edge.max, Math.max(edge.min, Math.round(start.initial + delta)));
        if (value === start.current) return;
        start.current = value;
        // High-rate mice can send several positions before the next paint.
        if (start.frame == null) {
          start.frame = requestAnimationFrame(() => {
            start.frame = null;
            onPreview(start.resize(start.current));
          });
        }
      }}
      onPointerCancel={finish}
      onPointerUp={finish}
      onLostPointerCapture={finish}
      onDoubleClick={() => onCommit(resize(null))}
      onKeyDown={(event) => {
        const step = event.shiftKey ? 36 : 12;
        const values = {
          [across ? "ArrowLeft" : "ArrowUp"]: edge.value - step,
          [across ? "ArrowRight" : "ArrowDown"]: edge.value + step,
          Home: edge.min, End: edge.max, Enter: null, " ": null,
        };
        if (!Object.hasOwn(values, event.key)) return;
        event.preventDefault();
        event.stopPropagation();
        onCommit(resize(values[event.key]));
      }}
    />
  );
}

export function DesktopFeedStack({ hudScale = 1, overlay, matchID, panels, boardTiles, initialOpenPanels, chatMessages, playerID, playerMap, live }) {
  const dock = useRef(null);
  // Store splitter positions and preferences in the unscaled layout space.
  const { width: screenWidth, height: screenHeight } = useWindowSize();
  const viewport = useMemo(() => ({
    width: screenWidth / hudScale, height: screenHeight / hudScale,
  }), [screenWidth, screenHeight, hudScale]);
  const [bounds, setBounds] = useState({ top: 0, height: 640, rem: 16 });
  const [prefs, setPrefs] = useState(() => readLeftMetaRailDesktopPrefs(undefined, { initialOpenPanels, matchID, overlay }));
  const [preview, setPreview] = useState(null);
  const save = (next) => setPrefs(writeLeftMetaRailDesktopPrefs(undefined, next, { matchID, overlay }));
  const widths = useMemo(
    () => desktopFeedWidths({ ...viewport, feedTop: bounds.top, overlay }, boardTiles, bounds.rem, hudScale),
    [viewport, boardTiles, bounds.top, bounds.rem, hudScale, overlay]
  );
  const current = preview ?? prefs;
  // A completed match can inherit an open live chat. Keep the saved preference
  // intact while excluding unavailable panels from the visible layout.
  const openPanels = panels.filter(panel => !panel.disabled && current.openPanels.includes(panel.id))
    .map(panel => panel.id);
  const width = desktopFeedWidth(current, widths);
  // Leave the centred hand and its dock clear when a wider panel could
  // reach them. Narrower panels can still extend alongside the hand.
  const heightLimit = width + 24 * bounds.rem > viewport.width / 2
    ? viewport.height - bounds.top - Math.min(8.5 * bounds.rem, viewport.height * 0.18)
    : bounds.height;
  const layout = desktopFeedLayout({ ...current, openPanels }, bounds.height, bounds.rem, heightLimit, hudScale);
  const widthTop = openPanels.includes("log") ? 0 : layout.log + layout.gap;
  const widthEdge = layout.lower && widths.max > widths.min && {
    id: "width", ...widths, value: width, top: widthTop, height: layout.lower.top - widthTop,
  };

  useLayoutEffect(() => {
    const element = dock.current;
    const measure = () => {
      const height = element.clientHeight;
      const top = element.getBoundingClientRect().top / hudScale;
      const rem = parseFloat(getComputedStyle(document.documentElement).fontSize);
      setBounds(prev => prev.height === height && prev.top === top && prev.rem === rem
        ? prev : { height, top, rem });
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, [hudScale]);

  const chatOpen = openPanels.includes("chat");
  const mutes = useContext(ChatMuteContext);
  // A snapshot at collapse avoids marking history, own messages or muted
  // players unread. Unlike the sound cue, the dot has no cooldown.
  const [readMessages, setReadMessages] = useState(chatMessages);
  const unread = useMemo(() => {
    if (chatOpen || !live || readMessages === chatMessages) return false;
    const seen = new Set(buildChatEntries(readMessages).map((entry) => entry.id));
    return buildChatEntries(chatMessages).some(({ id, actorId }) => {
      const player = playerMap[actorId];
      return actorId != null && actorId !== String(playerID) && !player?.isYou &&
        !seen.has(id) && !mutes?.muted.has(player?.chatKey ?? actorId);
    });
  }, [chatOpen, live, readMessages, chatMessages, playerID, playerMap, mutes]);

  const toggle = (id) => {
    if (id === "chat") setReadMessages(chatMessages);
    save(toggleDesktopFeed(prefs, layout, id));
  };
  return (
    <div className="settlehex-ui-feed-stack pointer-events-none fixed left-4 z-30" data-meta-left-rail-shell="true"
      style={{ width }}>
      <section
        ref={dock}
        className="relative h-full"
        aria-label="Game feed"
        data-meta-feed-dock="true"
        data-resizing={preview ? "true" : undefined}
        data-allow-interaction="true"
      >
        <TooltipProvider delay={0}>
          {panels.map((panel) => (
            <FeedFrame key={panel.id} panel={panel} open={openPanels.includes(panel.id)}
              width={width} height={layout[panel.id]} top={panel.id === "log" ? 0 : layout.log + layout.gap}
              unread={panel.id === "chat" && unread} onToggle={toggle} />
          ))}
        </TooltipProvider>
        {[layout.split, layout.lower, widthEdge].filter(Boolean).map((edge) => (
          <ResizeEdge key={edge.id} edge={edge} hudScale={hudScale}
            resize={(value) => {
              if (edge.id === "width") {
                return { ...prefs, customWidth: value != null,
                  panelWidth: value == null ? undefined : Math.round(Math.min(edge.max, Math.max(edge.min, value))) };
              }
              return { ...prefs, panelHeights: resizeDesktopFeed(prefs.panelHeights, layout, edge, value) };
            }}
            onPreview={setPreview} onCommit={save} />
        ))}
      </section>
    </div>
  );
}
