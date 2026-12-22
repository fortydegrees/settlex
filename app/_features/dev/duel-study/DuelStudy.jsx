"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState, useContext } from "react";
import {
  ArrowPathIcon,
  ArrowsRightLeftIcon,
  RectangleStackIcon,
  CubeIcon,
  CheckIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  ClockIcon,
  Cog6ToothIcon,
  EllipsisHorizontalIcon,
  PauseIcon,
  PlayIcon,
  QuestionMarkCircleIcon,
  SpeakerWaveIcon,
  SpeakerXMarkIcon,
  XMarkIcon,
} from "@heroicons/react/24/outline";
import { SEAT_FALLBACK_COLOR_IDS } from "../../theme/playerColors";
import { Popover } from "../../../ui/Popover";
import { GameScreenWithEffects } from "../../game/GameScreen";
import { createReactionChannel } from "../../game/reactions/reactionChannel";
import { TimerManager } from "../../../../server/timers/TimerManager";
import { startPractice, play, chooseMove, viewFor } from "./practice";
import "../../theme/hudGlass.css";
import "./duelStudy.css";

const PreviewContext = React.createContext(null);

const matchID = "dev-sandbox";
const seats = [
  { id: "0", name: "Red", data: { emoji: "😃", color: SEAT_FALLBACK_COLOR_IDS[0] } },
  { id: "1", name: "Ash", data: { emoji: "😎", color: SEAT_FALLBACK_COLOR_IDS[1] } },
];
const actions = [
  "rollDice",
  "endTurn",
  "moveRobber",
  "placeRoad",
  "placeCity",
  "placeSettlement",
  "buyDevCard",
  "playDevCardStart",
  "placeRoadFromDevCard",
  "cancelDevCardPlay",
  "setDevCardSelection",
  "confirmDevCardSelection",
  "confirmDevCardPlay",
  "discardResources",
  "maritimeTrade",
  "resign",
];

const positions = [
  ["bottom", "Above your hand"],
  ["top", "Below Ash"],
  ["fade", "Fade out"],
];

function Menu({ isMuted, onToggleMute, onOpenGameRules, onOpenGameSettings }) {
  const { review, restart, reviewing, dicePosition, setDicePosition } = useContext(PreviewContext);
  const [open, setOpen] = useState(false);
  const [panel, setPanel] = useState("menu");
  if (reviewing) return null;
  const back = [ChevronLeftIcon, "Back", "menu"];
  const items = {
    newGame: [
      back,
      [PlayIcon, "Play from start", () => restart("")],
      [ClockIcon, "Timed game", () => restart("timed")],
      [RectangleStackIcon, "Full hand", () => restart("hand")],
      [CubeIcon, "Roll a seven", () => restart("seven")],
      [ArrowsRightLeftIcon, "Opponent trade", () => restart("trade")],
    ],
    dice: [
      back,
      ...positions.map(([value, label]) => [
        CubeIcon, label, () => setDicePosition(value), value === dicePosition,
      ]),
    ],
    menu: [
      [ClockIcon, "Replay", review],
      [CubeIcon, "Dice position", "dice"],
      [isMuted ? SpeakerXMarkIcon : SpeakerWaveIcon, isMuted ? "Unmute audio" : "Mute audio", onToggleMute],
      [QuestionMarkCircleIcon, "Game rules", onOpenGameRules],
      [Cog6ToothIcon, "Settings", onOpenGameSettings],
      [ArrowPathIcon, "New game", "newGame"],
    ],
  }[panel];
  return (
    <Popover
      open={open}
      onOpenChange={(next) => {
        if (next) setPanel("menu");
        setOpen(next);
      }}
      align="end"
      sideOffset={8}
      triggerAriaLabel="Open match menu"
      triggerClassName="settlehex-ui-button settlehex-ui-button-utility settlehex-ui-game-utility h-11 w-11"
      triggerContent={<EllipsisHorizontalIcon className="h-8 w-8" aria-hidden="true" />}
      className="!w-[13rem]"
    >
      <div
        key={panel}
        data-mobile-match-menu="true"
        className="settlehex-ui-motion-arrive flex max-h-[calc(100dvh-5rem)] flex-col gap-ui-1.5 overflow-y-auto"
        data-allow-interaction="true"
      >
        {items.map(([Icon, label, action, selected]) => (
          <button
            type="button"
            key={label}
            aria-pressed={selected}
            className="settlehex-ui-game-menu-item settlehex-ui-game-menu-item-neutral settlehex-ui-focus flex min-h-[2.75rem] items-center gap-ui-3 rounded-control border px-ui-3 type-action-small"
            onClick={() => {
              if (typeof action === "string") {
                setPanel(action);
                return;
              }
              setOpen(false);
              action();
            }}
          >
            {selected === undefined && <Icon className="h-5 w-5" aria-hidden="true" />}
            {label}
            {selected && <CheckIcon className="ml-auto h-5 w-5" aria-hidden="true" />}
          </button>
        ))}
      </div>
    </Popover>
  );
}

function Playback({ cursor, last, seek, close }) {
  const [playing, setPlaying] = useState(false);
  useEffect(() => {
    if (!playing || cursor >= last) return;
    const tick = setTimeout(() => seek(cursor + 1), 1150);
    return () => clearTimeout(tick);
  }, [playing, cursor, last, seek]);
  function go(value) {
    setPlaying(false);
    seek(value);
  }
  const running = playing && cursor < last;
  return (
    <div className="duel-playback settlehex-ui-motion-arrive" role="group" aria-label="Replay">
      <button aria-label="Previous move" disabled={!cursor} onClick={() => go(cursor - 1)}>
        <ChevronLeftIcon />
      </button>
      <button
        aria-label={running ? "Pause" : "Play"}
        disabled={!last}
        onClick={() => {
          if (cursor === last) seek(0);
          setPlaying(!running);
        }}
      >
        {running ? <PauseIcon /> : <PlayIcon />}
      </button>
      <button aria-label="Next move" disabled={cursor === last} onClick={() => go(cursor + 1)}>
        <ChevronRightIcon />
      </button>
      <input
        aria-label="Move"
        type="range"
        min={0}
        max={last}
        value={cursor}
        onChange={(e) => go(+e.target.value)}
      />
      <span className="type-caption tabular-nums">
        {cursor} / {last}
      </span>
      <button aria-label="Return to game" onClick={close}>
        <XMarkIcon />
      </button>
    </div>
  );
}

function Practice({ scene, restart, dicePosition, setDicePosition }) {
  const [channel] = useState(() => createReactionChannel(matchID));
  const [messages, setMessages] = useState([
    { id: "local", kind: "activity", payload: "Only you can see this chat." },
  ]);
  const [state, setState] = useState(() => startPractice({ scene, timed: scene === "timed" }));
  const latest = useRef(state);
  const [frames] = useState(() => [viewFor(state, "0")]);
  const [cursor, seek] = useState(null);
  const reviewing = cursor != null;
  const paused = useRef(false);
  const [timerSnapshot, setTimer] = useState(null);
  const send = useCallback(
    (id, action) => {
      if (paused.current) return;
      const next = play(latest.current, id, action);
      if (next === latest.current) return;
      latest.current = next;
      frames.push(viewFor(next, "0"));
      setState(next);
    },
    [frames],
  );
  const moves = useMemo(
    () => Object.fromEntries(actions.map((move) => [move, (...args) => send("0", { move, args })])),
    [send],
  );
  const [clock] = useState(
    () =>
      new TimerManager({
        dispatch: ({ playerID, move }) => send(playerID, { move }),
      }),
  );
  useEffect(() => {
    if (reviewing) return;
    clock.onState(matchID, state, state.deltalog);
    setTimer(clock.getTimerSnapshot(matchID, state));
    if (state.ctx.gameover || state.ctx.activePlayers?.["1"] == null) return;
    // Leave time to watch the dice and payouts before Ash spends any cards.
    const wait = state.ctx.activePlayers["1"] === "postRoll" ? 2200 : 1250;
    const bot = setTimeout(() => {
      if (latest.current === state && !paused.current) send("1", chooseMove(state, "1"));
    }, wait);
    return () => clearTimeout(bot);
  }, [clock, state, reviewing, send]);
  useEffect(() => () => clock.deleteMatch(matchID), [clock]);
  function review() {
    paused.current = true;
    clock.deleteMatch(matchID);
    setTimer(null);
    seek(Math.max(0, frames.length - 2));
  }
  function resume() {
    paused.current = false;
    seek(null);
  }
  const frame = frames[cursor ?? frames.length - 1];
  const chat = useCallback(
    (payload) => {
      if (payload?.reaction) channel.publish("0", payload.reaction);
      else setMessages((old) => [...old, { id: old.length, sender: "0", payload }]);
    },
    [channel],
  );
  return (
    <PreviewContext.Provider value={{ review, reviewing, restart, dicePosition, setDicePosition }}>
      <GameScreenWithEffects
        {...frame}
        matchID={matchID}
        matchData={seats}
        matchMetadata={seats}
        isConnected
        isMultiplayer={false}
        disconnectPresence={null}
        idlePresence={null}
        isReplay={reviewing}
        replayCanShowResults={false}
        isActive={!reviewing && frame.isActive}
        moves={reviewing ? {} : moves}
        timerSnapshot={timerSnapshot}
        duelPreview={{ Menu, dicePosition }}
        chatMessages={reviewing ? [] : messages}
        reactionChannel={channel}
        sendChatMessage={chat}
        onWatchReplay={review}
        postgameNavigation={{
          exit: () => restart(""),
          showHomeInResults: false,
          play: { id: "practice", label: "New game", onClick: () => restart("") },
        }}
      />
      {reviewing && <Playback cursor={cursor} last={frames.length - 1} seek={seek} close={resume} />}
    </PreviewContext.Provider>
  );
}

export function DuelStudy() {
  const [scene, setScene] = useState(null);
  const [dicePosition, setDicePosition] = useState("bottom");
  const [run, setRun] = useState(0);
  useEffect(() => {
    const change = () => setScene(window.location.hash.slice(1));
    change();
    window.addEventListener("hashchange", change);
    return () => window.removeEventListener("hashchange", change);
  }, []);
  function restart(next) {
    if (scene === next) setRun((n) => n + 1);
    else window.location.hash = next;
  }
  return scene != null && (
    <Practice key={scene + ":" + run} scene={scene} restart={restart}
      dicePosition={dicePosition} setDicePosition={setDicePosition} />
  );
}
