"use client";

import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { AVATAR_REACTIONS } from "../../../../lib/shared/avatarReactions";
import { PlayerAvatarEmoji } from "../../account/PlayerAvatarEmoji";
import { Bubble, Picker, trayPlacement, usePortrait } from "./ReactionOverlay";

const ReactionContext = createContext(null);
export const defaultPalette = { columns: 5, options: AVATAR_REACTIONS };
// Only the development comparison overrides the layout.
export const ReactionLayoutContext = createContext({ design: "above", palette: defaultPalette });

export function AvatarReactionProvider({ match, blocked, children }) {
  const { reactionChannel, playerID, sendChatMessage, isConnected } = match;
  const session = useMemo(() => {
    if (blocked || isConnected === false || !reactionChannel) return null;
    return { channel: reactionChannel, playerID, send: playerID != null ? sendChatMessage : null };
  }, [blocked, isConnected, reactionChannel, playerID, sendChatMessage]);
  return <ReactionContext.Provider value={session}>{children}</ReactionContext.Provider>;
}

// Listen only while this portrait can display a reaction. The server echoes
// accepted picks to the sender too, so a dropped pick never looks delivered.
function useReaction(channel, seat) {
  const [symbol, setSymbol] = useState(null);
  useEffect(() => {
    let expiry;
    const unsubscribe = channel.subscribe(seat, next => {
      clearTimeout(expiry);
      setSymbol(next);
      expiry = setTimeout(() => setSymbol(null), 3500);
    });
    return () => {
      clearTimeout(expiry);
      unsubscribe();
    };
  }, [channel, seat]);
  return [symbol, setSymbol];
}

function IncomingReaction({ anchor, channel, seat, name }) {
  const { design } = useContext(ReactionLayoutContext);
  const [symbol] = useReaction(channel, seat);
  const box = usePortrait(anchor, Boolean(symbol), false);
  return <Bubble box={box} symbol={symbol} speaker={name || "Opponent"} opponent
    side={design === "drawer" && box?.left >= 86} />;
}

export function AvatarReactions({ chatKey, muted, name, children }) {
  const session = useContext(ReactionContext);
  const anchor = useRef(null);
  if (chatKey != null) {
    return (
      <>
        <span ref={anchor} className="absolute inset-0">{children}</span>
        {session && !muted && (
          <IncomingReaction key={chatKey} anchor={anchor} channel={session.channel} seat={chatKey} name={name} />
        )}
      </>
    );
  }
  if (!session?.send) return children;
  return <LocalReactions key={session.playerID} session={session}>{children}</LocalReactions>;
}

function LocalReactions({ session, children }) {
  const { design, palette, request } = useContext(ReactionLayoutContext);
  const [mode, setMode] = useState(null);
  const [symbol, setSymbol] = useReaction(session.channel, session.playerID);
  const anchor = useRef(null);
  const timer = useRef();
  const box = usePortrait(anchor, Boolean(mode || symbol), true);
  const placement = useMemo(() => box && trayPlacement(design, box, palette), [box, design, palette]);
  const close = useCallback(() => {
    clearTimeout(timer.current);
    setMode(null);
  }, []);
  const open = useCallback(source => {
    clearTimeout(timer.current);
    setSymbol(null);
    setMode(source);
  }, [setSymbol]);

  function leave() {
    clearTimeout(timer.current);
    if (mode === "hover") timer.current = setTimeout(close, 180);
  }
  function enter(event) {
    if (event.pointerType !== "mouse" || event.buttons || mode === "keyboard") return;
    if (anchor.current.querySelector('[aria-expanded="true"]')) return;
    clearTimeout(timer.current);
    if (mode) setMode("hover");
    else timer.current = setTimeout(() => open("hover"), 150);
  }

  useEffect(() => {
    if (request) open("preview");
  }, [request, open]);

  useEffect(() => {
    window.addEventListener("blur", close);
    return () => {
      clearTimeout(timer.current);
      window.removeEventListener("blur", close);
    };
  }, [close]);

  // Give the mouse time to cross the gap without placing a transparent hit
  // area over the board or the nearby build controls.
  useEffect(() => {
    if (mode !== "hover" || placement?.shape !== "above") return;
    const { style } = placement;
    function cross(event) {
      if (anchor.current?.contains(event.target) || event.target.closest(".reaction-tray")) return;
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
  }, [mode, box, placement, close]);

  useEffect(() => {
    if (!mode) return;
    function dismissOutside(event) {
      if (!anchor.current?.contains(event.target) && !event.target.closest(".reaction-tray")) close();
    }
    function escape(event) {
      if (event.key !== "Escape") return;
      event.preventDefault();
      if (mode === "keyboard") anchor.current?.querySelector("button")?.focus();
      close();
    }
    window.addEventListener("keydown", escape, true);
    window.addEventListener("pointerdown", dismissOutside, true);
    window.addEventListener("focusin", dismissOutside, true);
    return () => {
      window.removeEventListener("keydown", escape, true);
      window.removeEventListener("pointerdown", dismissOutside, true);
      window.removeEventListener("focusin", dismissOutside, true);
    };
  }, [mode, close]);

  return (
    <>
      <span ref={anchor} data-player-chat="" className="absolute inset-0"
        onPointerEnter={enter} onPointerLeave={leave}
        onClickCapture={event => {
          const tap = event.nativeEvent.pointerType === "touch" ||
            (event.detail > 0 && anchor.current.closest(".mobile-player-avatar"));
          if (tap && mode !== "tap") {
            event.stopPropagation();
            open("tap");
          } else close(); // Desktop click and a second tap keep the profile action.
        }}
        onKeyDownCapture={event => {
          if (event.key === "ArrowUp") {
            event.preventDefault();
            open("keyboard");
          }
        }}>
        {children ?? (
          <button type="button" aria-label="Choose a reaction"
            className="settlehex-ui-focus absolute inset-0 rounded-control" onClick={() => open("keyboard")} />
        )}
      </span>
      {/* Warm the avatar sheets before the first pick. */}
      <span aria-hidden="true" className="sr-only">{palette.options.map(emoji =>
        <PlayerAvatarEmoji key={emoji} emoji={emoji} />)}</span>
      <Picker key={design + palette.options.length} placement={placement} box={box} options={palette.options}
        open={Boolean(mode)} keyboard={mode === "keyboard"}
        onEnter={event => { if (event.pointerType === "mouse" && mode !== "keyboard") open("hover"); }}
        onLeave={leave} onPick={reaction => {
          if (mode === "keyboard") anchor.current?.querySelector("button")?.focus();
          close();
          session.send({ reaction });
        }} />
      <Bubble box={box} symbol={mode ? null : symbol} side={design === "drawer" && placement?.shape === "drawer"} />
    </>
  );
}
