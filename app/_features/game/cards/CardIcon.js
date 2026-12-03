/* eslint-disable @next/next/no-img-element */
import React from "react";
import { AnimatedCount } from "./AnimatedCount";
import {
  getClassicResourceIconPath,
  getResourceIconPath,
  handleThemeImageError,
} from "../../theme/themes";
import { TradeTag } from "./tradeTag";

export const CardIcon = ({
  resourceCount,
  resource,
  player,
  onResourceClick,
  discardControl,
  tradeControl,
  themeId,
  isLast = false,
  compact = false,
}) => {
  const handleClick = () => {
    if (onResourceClick) {
      onResourceClick(resource);
    }
  };
  const iconSrc = getResourceIconPath(themeId, resource);
  const iconFallback = getClassicResourceIconPath(resource);
  const isInteractive = Boolean(onResourceClick || discardControl || tradeControl);
  const Container = isInteractive ? "button" : "div";

  return (
    <Container
      className={`flex items-center ${isLast ? "" : compact ? "mr-ui-1" : "mr-ui-6"} ${isInteractive ? "settlehex-ui-focus enabled:cursor-pointer" : ""} ${discardControl || tradeControl ? "resource-action-hand" : onResourceClick ? "settlehex-hud-resource-trigger" : ""}`}
      id={`p${player}-${resource}`}
      type={isInteractive ? "button" : undefined}
      aria-label={tradeControl ? `Give ${tradeControl.rate} ${resource.toLowerCase()}` : discardControl ? `Discard ${resource.toLowerCase()}, ${resourceCount} available` : onResourceClick ? `Trade ${resource}` : undefined}
      onClick={onResourceClick ? handleClick : undefined}
      disabled={discardControl ? !discardControl.enabled : tradeControl ? !tradeControl.enabled && !tradeControl.delta : undefined}
      data-resource-action-hand={resource}
      data-trade-lit={tradeControl?.enabled || undefined}
      data-empty={discardControl && resourceCount === 0 ? "true" : undefined}
    >
      <span className={`${compact ? "w-5 type-hud-resource-wide" : "w-7 type-hud-resource-desktop"} text-center select-none text-ink-hud-on-glass mr-ui-1 drop-shadow-[0_1.2px_1.2px_rgba(0,0,0,0.8)]`}>
        <AnimatedCount
          value={resourceCount}
          className="resource-dock-count"
          ariaLabel={`${resourceCount} ${resource}`}
        />
      </span>
      <img
        src={iconSrc}
        alt=""
        className={`${compact ? "h-6 w-6" : "h-10 w-10"} object-contain`}
        draggable={false}
        onError={(event) => handleThemeImageError(event, iconFallback)}
      />
      <TradeTag tradeControl={tradeControl} />
    </Container>
  );
};
