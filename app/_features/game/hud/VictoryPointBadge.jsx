import React, { useMemo, useRef } from "react";
import { getPublicVictoryPoints, getVictoryPoints } from "@settlehex/game-core";
import { Tooltip } from "../../../ui/Tooltip";
import { AnimatedCount } from "../cards/AnimatedCount";
import { getVpDisplay } from "./PlayerAvatarStatsUtils";

export function VictoryPointBadge({
  className, core, playerId, isMe, revealHand = false, vpDisplayOverride, clearAboveRef,
}) {
  const badgeRef = useRef(null);
  const publicPoints = useMemo(
    () => vpDisplayOverride?.publicPoints ??
      (playerId != null && core ? getPublicVictoryPoints(core, playerId) : 0),
    [core, playerId, vpDisplayOverride?.publicPoints]
  );
  const totalPoints = useMemo(
    () => vpDisplayOverride?.totalPoints ??
      (playerId != null && core ? getVictoryPoints(core, playerId) : 0),
    [core, playerId, vpDisplayOverride?.totalPoints]
  );
  const score = getVpDisplay({ publicPoints, totalPoints, isMe, revealHand });

  // The phone dock moves when the card tray opens and gives way to taller drawers.
  const tooltipOffset = ({ side }) => {
    const above = clearAboveRef?.current;
    if (side !== "top" || !above || !badgeRef.current) return 10;
    const clearance = badgeRef.current.getBoundingClientRect().top - above.getBoundingClientRect().top;
    return 10 + Math.max(0, clearance);
  };

  return (
    <span className={className} ref={badgeRef}>
      <AnimatedCount
        value={score}
        motionValue={isMe || revealHand ? totalPoints : publicPoints}
        className="player-vp-count"
        ariaLabel={`Victory points: ${score}`}
      />
      {/* Keep the count mounted and animating when the first hidden point arrives. */}
      {isMe && totalPoints > publicPoints && (
        <Tooltip
          label={`Opponents see ${publicPoints}`}
          triggerAriaLabel="Show public victory points"
          sideOffset={tooltipOffset}
          openOnTouch
        >
          <button type="button" className="player-vp-trigger settlehex-ui-focus absolute inset-0 rounded-pill" />
        </Tooltip>
      )}
    </span>
  );
}
