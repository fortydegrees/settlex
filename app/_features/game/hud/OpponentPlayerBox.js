import React from "react";
import "./OpponentPlayerBox.css";
import { ResizeRegion } from "../../../ui/ResizeRegion";
import resCardBackIcon from "../../../../public/svgs/cards/resource/card_rescardback.svg";
import devCardBackIcon from "../../../../public/svgs/cards/development/card_devcardback.svg";
import { CardStack } from "../cards/CardStack";
import { PlayerAvatarStats } from "./PlayerAvatarStats";
import { getOpponentResourceBadgeTone } from "./OpponentPlayerBoxUtils";
import { ReplayHandCards } from "../cards/ReplayHandCards";
import { PlayerAvatarMenu } from "../feed/PlayerChatMenu";

const OpponentPlayerBoxComponent = ({
  player,
  chatPlayer,
  pendingPayout,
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
  const devCount = player.devCards?.length ?? 0;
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
            <ResizeRegion axis="width">
              <div className="flex items-center gap-x-ui-3">
                <div id={`p${player.id}-resources`}>
                  <CardStack
                    count={resourceCount}
                    src={resCardBackIcon}
                    alt="Resource cards"
                    badgeTone={resourceBadgeTone}
                    imageClassName="object-contain"
                  />
                </div>
                <div id={`p${player.id}-devcards`}>
                  <CardStack
                    count={devCount}
                    src={devCardBackIcon}
                    alt="Dev cards"
                  />
                </div>
              </div>
            </ResizeRegion>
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
