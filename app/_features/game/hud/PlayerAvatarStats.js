import Image from "../../../ui/NextImage";
import { useMemo, useRef } from "react";
import longestRoadIcon from "../../../../public/svgs/icon_longest_road.svg";
import largestArmyIcon from "../../../../public/svgs/icon_largest_army.svg";
import resCardBackIcon from "../../../../public/svgs/cards/resource/card_rescardback.svg";
import { AnimatedCount } from "../cards/AnimatedCount";
import { Presence } from "../../../ui/Presence";
import { getDiscardRequirement } from "../model/gameScreenCommandState";
import { useLiveTurnTimer } from "./LiveTurnTimer";
import {
  getLongestRoadLength,
  getVictoryPoints,
  getPublicVictoryPoints,
} from "@settlehex/game-core";
import { getVpDisplay } from "./PlayerAvatarStatsUtils";
import { getPlayerColorOption, getPlayerNameHex } from "../../theme/playerColors";
import "../../theme/hudGlass.css";
import "./PlayerAvatarStats.css";

const formatPresenceTimer = (ms) => {
  if (ms == null) return null;
  const totalSeconds = Math.max(0, Math.floor(ms / 1000));
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = String(totalSeconds % 60).padStart(2, "0");
  return `${minutes}:${seconds}`;
};

export function DiscardPresence({ count, above, timerSnapshot, hidden }) {
  const lastCount = useRef(null);
  const lastTimer = useRef(null);
  if (count > 0) lastCount.current = count;
  const open = count > 0 && !hidden;
  const { timerText } = useLiveTurnTimer({ timerSnapshot, enabled: open });
  if (open) lastTimer.current = timerText;
  const visibleTime = open ? timerText : lastTimer.current;
  if (hidden || lastCount.current == null) return null;
  return (
    <div
      className={`settlehex-ui-motion-presence pointer-events-none absolute inset-x-0 flex justify-center ${above ? "bottom-full mb-ui-2" : "top-full mt-ui-2"}`}
      data-open={open}
      aria-hidden={!open || undefined}
    >
      <span className="settlehex-hud-presence settlehex-hud-presence--neutral inline-flex min-w-[7rem] items-center justify-center gap-ui-1 rounded-pill px-ui-2.5 py-ui-0.5 type-hud-presence whitespace-nowrap">
        <Image src={resCardBackIcon} alt="" width={12} height={15} />
        <span>Discarding {lastCount.current}</span>
        {visibleTime ? <span className="inline-block min-w-[1.75rem] tabular-nums text-right">{visibleTime}</span> : null}
      </span>
    </div>
  );
}

// The tab above the bar names the seat whose turn it is and carries its clock.
function SeatTurnTab({ label, timer, tone, warning }) {
  const { timerText } = useLiveTurnTimer({
    timerSnapshot: timer?.timerSnapshot ?? null,
    enabled: Boolean(timer?.timerSnapshot),
    statusType: timer?.statusType,
    statusKind: timer?.statusKind,
  });
  return (
    <span
      className={`settlehex-hud-nameplate player-avatar-stats__turn-tab ${warning ? "settlehex-hud-nameplate--warning" : ""}`}
      data-tone={tone ?? undefined}
      title={label}
    >
      <span className="truncate">{label}</span>
      {timerText ? <span className="player-avatar-stats__turn-tab-timer tabular-nums">{timerText}</span> : null}
    </span>
  );
}

export const PlayerAvatarStats = ({
  player,
  core,
  coreTopology,
  isMe,
  turnRole = null,
  turnTimer = null,
  presence,
  showDiscardPresence = false,
  discardTimer = null,
  presenceAbove = false,
  vpDisplayOverride,
  knightDisplayOverride,
  statsPanelChildren = null,
  statsPanelClassName = "",
  avatarClassName = "",
  showStatsPanelNameplate = true,
  statsPanelChildrenClassName = "flex min-w-0 flex-1 items-center justify-center gap-x-ui-3",
}) => {
  const playerId = player?.id ?? null;
  const currentRoadLength = useMemo(
    () =>
      playerId != null && core && coreTopology
        ? getLongestRoadLength(core, coreTopology, playerId)
        : 0,
    [core, coreTopology, playerId]
  );
  const totalPoints = useMemo(
    () =>
      vpDisplayOverride?.totalPoints ??
      (playerId != null && core ? getVictoryPoints(core, playerId) : 0),
    [core, playerId, vpDisplayOverride?.totalPoints]
  );
  const publicPoints = useMemo(
    () =>
      vpDisplayOverride?.publicPoints ??
      (playerId != null && core ? getPublicVictoryPoints(core, playerId) : 0),
    [core, playerId, vpDisplayOverride?.publicPoints]
  );

  if (!player) return null;

  const avatarColor = player.color
    ? getPlayerColorOption(player.color).gradient
    : "from-slate-500 to-slate-800";
  const currentArmySize =
    knightDisplayOverride?.knightsPlayed ?? player.knightsPlayed ?? 0;
  const hasLongestRoad = core?.awards?.longestRoadOwnerId === playerId;
  const displayedLargestArmyOwnerId =
    knightDisplayOverride?.largestArmyOwnerId ?? core?.awards?.largestArmyOwnerId;
  const hasLargestArmy = displayedLargestArmyOwnerId === playerId;
  const vpDisplay = getVpDisplay({ publicPoints, totalPoints, isMe });
  const vpMotionValue = isMe ? totalPoints : publicPoints;
  const isDisconnected = presence?.status === "disconnected";
  const isIdle = presence?.status === "idle";
  const isSeatWarning = isDisconnected || isIdle;
  const presenceLabel = presence?.status === "idle" ? "Idle" : "Disconnected";
  const presenceTimerText =
    isSeatWarning && presence?.remainingMs != null
      ? formatPresenceTimer(presence.remainingMs)
      : null;
  const { discardCount } = getDiscardRequirement({ coreTurn: core?.turn, playerID: playerId, player });
  const hasExtendedStatsPanel = Boolean(statsPanelChildren);
  const displayName =
    String(player.name ?? player.username ?? `Player ${player.id}`).trim() ||
    `Player ${player.id}`;
  // Turn roles: "turn" lights the seat in its colour, "act" marks a player who
  // must act on someone else's turn, "waiting" lets the seat sit back.
  const seatHex = getPlayerNameHex(player.color) ?? "#64748b";
  const showOwnTurnTab = !showStatsPanelNameplate && (turnRole === "turn" || turnRole === "act");
  const ownTurnTabLabel = turnRole === "act" ? "Your move" : "Your turn";
  const turnTabTone = turnRole === "turn" || turnRole === "act" ? turnRole : null;
  const statsPanelBaseClassName = hasExtendedStatsPanel
    ? "settlehex-hud-glass settlehex-hud-glass--compact relative -ml-ui-4 flex h-20 min-w-[17.75rem] items-center rounded-l-none rounded-r-panel border-l-0 py-ui-1 pl-ui-8 pr-ui-4"
    : "settlehex-hud-glass settlehex-hud-glass--compact -ml-ui-4 flex h-20 items-center gap-x-ui-2 rounded-l-none rounded-r-panel border-l-0 px-ui-3 pl-ui-8";
  const vpBadgeClassName =
    hasExtendedStatsPanel && showStatsPanelNameplate
      ? "settlehex-hud-vp-badge absolute bottom-0 right-0 z-20 translate-x-1/2 translate-y-1/2 transform"
      : "settlehex-hud-vp-badge absolute right-0 top-0 z-10 -translate-y-1/2 translate-x-1/2 transform";
  const statsBlock = (
    <div className="player-avatar-stats__awards flex shrink-0 flex-col gap-y-ui-1">
      <div className="flex items-center" id={`p${player.id}-longest-road`}>
        <div className="w-8 h-8 flex items-center justify-center">
          <Image
            src={longestRoadIcon}
            alt="Longest road"
            width={28}
            height={28}
            className="object-contain"
          />
        </div>
        <AnimatedCount
          value={currentRoadLength}
          className={`w-6 text-center drop-shadow-[0_1.2px_1.2px_rgba(0,0,0,0.8)] ${
            hasLongestRoad ? "type-hud-award-desktop-earned text-ink-hud-award" : "type-hud-award-desktop text-ink-hud-on-glass"
          }`}
          ariaLabel={`Longest road: ${currentRoadLength}`}
        />
      </div>
      <div className="flex items-center" id={`p${player.id}-largest-army`}>
        <div className="w-8 h-8 flex items-center justify-center">
          <Image
            src={largestArmyIcon}
            alt="Largest army"
            width={28}
            height={28}
            className="object-contain"
          />
        </div>
        <AnimatedCount
          value={currentArmySize}
          className={`w-6 text-center drop-shadow-[0_1.2px_1.2px_rgba(0,0,0,0.8)] ${
            hasLargestArmy ? "type-hud-award-desktop-earned text-ink-hud-award" : "type-hud-award-desktop text-ink-hud-on-glass"
          }`}
          ariaLabel={`Largest army: ${currentArmySize}`}
        />
      </div>
    </div>
  );

  return (
    <div
      className="player-avatar-stats relative"
      data-turn-role={turnRole ?? undefined}
      style={{ "--seat-colour": seatHex }}
    >
      <div
        className={`player-avatar-stats__seat relative flex items-start ${
          isSeatWarning ? "seat-disconnected-pulse" : ""
        }`}
      >
        <span className="player-avatar-stats__turn-ring" aria-hidden={true} />
        <div className="player-avatar-stats__avatar flex w-20 items-center justify-center">
          <span className="flex relative">
            <div
              className={`settlehex-hud-avatar relative z-10 h-20 w-20 bg-gradient-to-t ring-4 flex justify-center items-center text-6xl ${
                isSeatWarning ? "seat-disconnected-avatar" : ""
              } ${avatarColor} ${avatarClassName}`}
            >
              {player.emoji || "🤠"}
            </div>
            <span className={vpBadgeClassName}>
              <AnimatedCount
                value={vpDisplay}
                motionValue={vpMotionValue}
                className="player-vp-count"
              />
            </span>
            {isSeatWarning && (
              <span className="absolute bottom-1 right-1 text-[1rem] leading-none">
                ⚠️
              </span>
            )}
          </span>
        </div>
        <span
          className={`player-avatar-stats__panel ${statsPanelBaseClassName} ${
            isSeatWarning
              ? "settlehex-hud-glass--warning seat-disconnected-panel"
              : ""
          } ${statsPanelClassName}`}
        >
          {hasExtendedStatsPanel ? (
            <>
              {showStatsPanelNameplate ? (
                <SeatTurnTab
                  label={displayName}
                  timer={turnRole === "turn" ? turnTimer : null}
                  tone={turnTabTone}
                  warning={isSeatWarning}
                />
              ) : null}
              <Presence show={showOwnTurnTab} className="player-avatar-stats__own-tab-slot">
                <SeatTurnTab label={ownTurnTabLabel} timer={turnTimer} tone={turnTabTone} />
              </Presence>
              <span className="flex w-full items-center">
                {statsBlock}
                <span
                  className="settlehex-hud-divider mx-ui-4 h-14 w-px shrink-0 rounded-pill"
                  aria-hidden={true}
                />
                <span className={statsPanelChildrenClassName}>
                  {statsPanelChildren}
                </span>
              </span>
            </>
          ) : (
            statsBlock
          )}
        </span>
      </div>
      <Presence
        show={isSeatWarning}
        className="pointer-events-none absolute inset-x-0 top-full mt-ui-2 flex justify-center"
      >
        <span className="settlehex-hud-presence inline-flex min-w-[7rem] items-center justify-center gap-ui-0 rounded-pill px-ui-2.5 py-ui-0.5 type-hud-presence whitespace-nowrap">
          <span>{presenceLabel}</span>
          {presenceTimerText ? (
            <span className="inline-block min-w-[2rem] tabular-nums text-right">
              {presenceTimerText}
            </span>
          ) : null}
        </span>
      </Presence>
      {showDiscardPresence && (
        <DiscardPresence count={discardCount} above={presenceAbove} timerSnapshot={discardTimer} hidden={isSeatWarning} />
      )}
    </div>
  );
};
