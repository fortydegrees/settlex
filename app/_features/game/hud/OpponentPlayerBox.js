import React from "react";
import "./OpponentPlayerBox.css";
import { ResizeRegion } from "../../../ui/ResizeRegion";
import { CardStack } from "../cards/CardStack";
import { DEFAULT_STACK_MAX_WIDTH } from "../cards/CardStackLayout";
import { DEV_CARD_BACK_SRC } from "../cards/devCardDisplayUtils";
import { resourceArtwork } from "../cards/resourceArtwork";
import { PlayerAvatarStats } from "./PlayerAvatarStats";
import { getOpponentResourceBadgeTone } from "./OpponentPlayerBoxUtils";
import { ReplayHandCards } from "../cards/ReplayHandCards";
import { PlayerAvatarMenu } from "../feed/PlayerChatMenu";
import { getOpponentDevStack } from "../effects/opponentDraws";

// Share the flight URLs so a short payment never waits on a second download.
const RESOURCE_CARD_BACK_SRC = resourceArtwork(null).src;

const OpponentPlayerBoxComponent = ({
  player,
  chatPlayer,
  pendingPayout,
  draws,
  gameLogSeq,
  presence,
  core,
  coreTopology,
  turnRole = null,
  turnTimer = null,
  diceDock = false,
  knightDisplayOverride,
  compact = false,
  revealHand = false,
  themeId,
}) => {
  if (!player) return null;

  const resourceCount = Math.max(0, (player.resources?.length ?? 0) - (pendingPayout?.total ?? 0));
  const liveHand = draws != null;
  const liveDuel = liveHand && core?.players?.length === 2;
  const devStack = getOpponentDevStack(player.devCards?.length ?? 0, draws ?? [], player.id, gameLogSeq);
  const isSeatWarning =
    presence?.status === "disconnected" || presence?.status === "idle";
  const discardLimit = core?.ruleset?.discardLimit ?? 7;
  const resourceBadgeTone = getOpponentResourceBadgeTone({
    resourceCount,
    discardLimit,
  });
  const isOverLimit = resourceBadgeTone === "danger";
  const dangerPanelClassName =
    !isSeatWarning && isOverLimit ? "settlehex-hud-glass--danger" : "";
  const dangerAvatarClassName =
    !isSeatWarning && isOverLimit
      ? "settlehex-hud-avatar--danger"
      : "";

  return (
    <div
      id={`p${player.id}-opponent-box`}
      className={`opponent-player-box relative flex shrink-0 items-start ${
        revealHand
          ? `opponent-player-box--revealed ${compact ? "opponent-player-box--compact" : ""}`
          : compact ? "opponent-player-box--scaled" : ""
      }`}
    >
      <PlayerAvatarStats
        player={player}
        presence={presence}
        core={core}
        coreTopology={coreTopology}
        isMe={false}
        revealHand={revealHand}
        turnRole={turnRole}
        turnTimer={turnTimer}
        knightDisplayOverride={knightDisplayOverride}
        statsPanelClassName={[
          isSeatWarning ? "seat-disconnected-pulse" : "",
          dangerPanelClassName,
        ].filter(Boolean).join(" ")}
        avatarClassName={dangerAvatarClassName}
        avatarMenu={chatPlayer && <PlayerAvatarMenu player={chatPlayer} chatKey={String(player.id)} />}
        statsPanelChildrenClassName={revealHand ? "flex min-w-0 flex-1 items-center justify-start gap-x-ui-3" : undefined}
        statsPanelChildren={
          revealHand ? (
            <ReplayHandCards player={player} themeId={themeId} compact={compact} />
          ) : (
            <div
              className={`items-center gap-x-ui-3 ${liveDuel ? "grid justify-items-center" : "flex"}`}
              data-live-hand={liveHand ? "" : undefined}
              style={liveDuel ? { gridTemplateColumns: `repeat(2, ${DEFAULT_STACK_MAX_WIDTH}px)` } : undefined}
            >
              <ResizeRegion axis="width" className="relative" id={`p${player.id}-resources`}>
                <CardStack
                  count={resourceCount}
                  src={RESOURCE_CARD_BACK_SRC}
                  alt="Resource cards"
                  badgeTone={resourceBadgeTone}
                  imageClassName="object-contain"
                  resourceBack
                  animateBadge={liveHand}
                  outlineEmpty={liveDuel}
                />
              </ResizeRegion>
              <ResizeRegion axis="width" className="relative" id={`p${player.id}-devcards`}>
                <CardStack
                  {...devStack}
                  src={DEV_CARD_BACK_SRC}
                  alt="Dev cards"
                  animateBadge={liveHand}
                  outlineEmpty={liveDuel}
                />
              </ResizeRegion>
            </div>
          )
        }
      />
      {/* While it is this seat's turn the dice rest here (TurnDice finds it). */}
      {diceDock ? <span className="opponent-player-box__dice-dock" data-turn-dice-anchor="opponent" aria-hidden={true} /> : null}
    </div>
  );
};

export const OpponentPlayerBox = React.memo(OpponentPlayerBoxComponent);
OpponentPlayerBox.displayName = "OpponentPlayerBox";
