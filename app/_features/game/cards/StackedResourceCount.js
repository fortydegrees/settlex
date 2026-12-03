/* eslint-disable @next/next/no-img-element */
import React from "react";
import { AnimatedCount } from "./AnimatedCount";
import { getResourceIconPath, getClassicResourceIconPath, handleThemeImageError } from "../../theme/themes";
import { TradeTag } from "./tradeTag";

export const StackedResourceCount = ({
  playerId,
  resource,
  count,
  canQuickTrade,
  discardControl,
  tradeControl,
  onResourceClick,
  themeId,
}) => {
  const iconSrc = getResourceIconPath(themeId, resource);
  const iconFallback = getClassicResourceIconPath(resource);
  const content = (
    <>
      <img
        src={iconSrc}
        alt=""
        className="h-6 w-6 object-contain drop-shadow-[0_1px_1px_rgba(15,23,42,0.38)] min-[400px]:h-7 min-[400px]:w-7"
        draggable={false}
        onError={(event) => handleThemeImageError(event, iconFallback)}
      />
      <span className="type-hud-resource text-ink-hud-on-glass drop-shadow-[0_1px_1px_rgba(15,23,42,0.48)] min-[400px]:type-hud-resource-wide">
        <AnimatedCount
          value={count}
          className="resource-dock-count"
          ariaLabel={`${count} ${resource}`}
        />
      </span>
      <TradeTag tradeControl={tradeControl} />
    </>
  );

  if (canQuickTrade || discardControl || tradeControl) {
    return (
      <button
        type="button"
        id={`p${playerId}-${resource}`}
        className={`mobile-resource-count-trigger flex min-w-[1.9rem] flex-col items-center justify-end gap-ui-0.5 rounded-small px-ui-0.5 py-ui-1 min-[400px]:min-w-[2.2rem] ${discardControl || tradeControl ? "resource-action-hand settlehex-ui-focus" : "settlehex-hud-resource-trigger"}`}
        onClick={() => onResourceClick(resource)}
        disabled={discardControl ? !discardControl.enabled : tradeControl ? !tradeControl.enabled && !tradeControl.delta : undefined}
        aria-label={tradeControl ? `Give ${tradeControl.rate} ${resource.toLowerCase()}` : discardControl ? `Discard ${resource.toLowerCase()}, ${count} available` : `Trade ${resource}`}
        data-resource-action-hand={discardControl || tradeControl ? resource : undefined}
        data-trade-lit={tradeControl?.enabled || undefined}
        data-empty={discardControl && count === 0 ? "true" : undefined}
        data-allow-interaction="true"
      >
        {content}
      </button>
    );
  }

  return (
    <span
      id={`p${playerId}-${resource}`}
      className="flex min-w-[1.9rem] flex-col items-center justify-end gap-ui-0.5 px-ui-0.5 py-ui-1 min-[400px]:min-w-[2.2rem]"
    >
      {content}
    </span>
  );
};

