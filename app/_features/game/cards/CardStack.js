import React from "react";
import { AnimatedCount } from "./AnimatedCount";
import Image from "../../../ui/NextImage";
import { Presence } from "../../../ui/Presence";
import { DEFAULT_STACK_MAX_WIDTH, getCardStackLayout } from "./CardStackLayout";
import { getBadgeClasses } from "./CardStackStyles";

export const CardStack = ({
  count = 0,
  arrivals = [],
  resourceBack = false,
  animateBadge = false,
  outlineEmpty = false,
  src,
  alt,
  cardWidth = 52,
  cardHeight = 72,
  stackOffset = 16,
  maxVisible,
  maxStackWidth = DEFAULT_STACK_MAX_WIDTH,
  badgeMinCount = 3,
  badgeTone = "default",
  className = "",
  imageClassName = "object-contain drop-shadow-md",
}) => {
  const layout = getCardStackLayout({
    count,
    incoming: arrivals.length,
    cardWidth,
    stackOffset,
    maxVisible,
    maxStackWidth,
    badgeMinCount,
  });

  const empty = layout.isEmpty && outlineEmpty;
  const kind = resourceBack ? "resource" : "development";
  const badge = (
    <div className={getBadgeClasses(badgeTone)}>
      <AnimatedCount value={count} />
    </div>
  );

  return (
    <div
      className={`relative h-[72px] ${className}`}
      data-card-stack=""
      role={empty ? "img" : undefined}
      aria-label={empty ? `No ${kind} cards` : undefined}
      style={{ width: `${layout.width}px` }}
    >
      {Array.from({ length: layout.visibleCount }, (_, i) => {
        const placeholder = layout.isEmpty && i === 0;
        const reserved = arrivals[i - count];
        return (
          <div
            key={i}
            className="absolute left-0 top-0"
            data-stack-card=""
            data-empty-card={placeholder && empty ? kind : undefined}
            data-stack-front={i === Math.max(0, Math.min(count, layout.visibleCount) - 1) ? "" : undefined}
            data-draw-slot={reserved}
            data-resource-back={resourceBack && i < count ? "" : undefined}
            aria-hidden={i >= count || undefined}
            style={{ transform: `translateX(${i * layout.offset}px)`, zIndex: i, width: cardWidth, height: cardHeight }}
          >
            {(i < count || placeholder) && (
              <Image
                src={src}
                alt={alt}
                width={cardWidth}
                height={cardHeight}
                className={`h-full w-full ${imageClassName} ${placeholder && !empty ? "opacity-30" : ""}`}
              />
            )}
          </div>
        );
      })}
      {animateBadge ? (
        <Presence show={layout.showBadge} appear={false} className="absolute right-0 top-0 z-20">
          {badge}
        </Presence>
      ) : layout.showBadge && badge}
    </div>
  );
};
