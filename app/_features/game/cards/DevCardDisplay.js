import React, { useMemo } from "react";
import Image from "../../../ui/NextImage";
import "../../theme/hudGlass.css";
import "./DevCardDisplay.css";
import {
  DEV_CARD_SVGS,
  DEV_CARD_TEXT,
  getDevCardHandGroups,
} from "./devCardDisplayUtils";
import { Tooltip, TooltipProvider } from "../../../ui/Tooltip";
import { AnimatedCount } from "./AnimatedCount";
import { cardHeightForWidth } from "./CardStackLayout";

const CARD_WIDTH = 52;
const CARD_HEIGHT = cardHeightForWidth(CARD_WIDTH);
const DOCK_PADDING_X = 12;
const DOCK_ITEM_GAP = 10;
const STACK_OFFSET = 16;

const DevCardTooltipContent = ({ item }) => {
  const text = DEV_CARD_TEXT[item.type];
  const countLabel = item.count > 1 ? ` x${item.count}` : "";

  return (
    <span className="block max-w-[12rem] text-center">
      <span className="block type-hud-tooltip-title text-ink-primary">
        {text.name}
        {countLabel}
      </span>
      <span className="mt-ui-0.5 block type-hud-tooltip-body text-ink-secondary">
        {text.description}
      </span>
    </span>
  );
};

const DevCardDockItem = ({
  item,
  left,
  playerId,
  activeCardType,
  onPlayCard,
}) => {
  const arrival = item.arriving && (
    <span data-devcard-arrival="" aria-hidden="true" style={item.count ? undefined : { left }} />
  );
  if (!item.count) return arrival;
  const text = DEV_CARD_TEXT[item.type];
  const isActive = activeCardType === item.type;
  const className = [
    "devcard-card",
    item.isPlayable ? "devcard-playable" : "devcard-disabled",
    isActive ? "devcard-active" : "",
  ]
    .filter(Boolean)
    .join(" ");

  return (
    <Tooltip
      label={<DevCardTooltipContent item={item} />}
      className="devcard-tooltip px-ui-2.5 py-ui-1.5"
      side="top"
      sideOffset={item.isPlayable ? 28 : 10}
      triggerAriaLabel={`${text.name}. ${text.description}`}
    >
      <button
        id={playerId != null ? `p${playerId}-devcard-${item.type}` : undefined}
        type="button"
        className={className}
        aria-disabled={!item.isPlayable}
        onClick={(event) => {
          if (!item.isPlayable || !onPlayCard) {
            event.preventDefault();
            return;
          }
          onPlayCard(item.type, event.currentTarget);
        }}
        style={{ left, width: item.layout.width }}
      >
        {Array.from({ length: item.layout.visibleCount }).map((_, cardIndex) => (
          <span
            key={`devcard-stack-${item.type}-${cardIndex}`}
            className="devcard-stack-card"
            data-devcard-front={cardIndex === item.layout.visibleCount - 1 || undefined}
            style={{
              left: `${cardIndex * item.layout.offset}px`,
              zIndex: cardIndex + 1,
            }}
          >
            <Image
              src={DEV_CARD_SVGS[item.type]}
              alt=""
              width={CARD_WIDTH}
              height={CARD_HEIGHT}
              className="devcard-image"
            />
            {item.layout.showBadge && cardIndex === item.layout.visibleCount - 1 && (
              <span className="devcard-copy-badge" aria-hidden="true">
                <AnimatedCount value={item.count} />
              </span>
            )}
          </span>
        ))}
        {arrival}
      </button>
    </Tooltip>
  );
};

export const DevCardDisplay = ({
  cards = [],
  incomingCard,
  playerId = null,
  playableCountsByType = {},
  onPlayCard,
  activeCardType,
  badgeMinCount = 3,
  containerRef = null,
  forceMount = false,
  embedded = false,
  cardWidth = CARD_WIDTH,
}) => {
  const dockItems = useMemo(
    () =>
      getDevCardHandGroups({
        cards,
        incomingCard,
        playableCountsByType,
        cardWidth,
        stackOffset: STACK_OFFSET,
        maxStackWidth: cardWidth + STACK_OFFSET,
        badgeMinCount,
      }),
    [badgeMinCount, cards, cardWidth, incomingCard, playableCountsByType]
  );
  // Keep the neighbours mounted and slide them directly to their next
  // positions when a group leaves or an incoming card needs a space.
  let trackWidth = 0;
  const offsets = dockItems.map((item, index) => {
    const left = index ? trackWidth + DOCK_ITEM_GAP : 0;
    trackWidth = left + item.layout.width;
    return left;
  });
  const boxWidth = DOCK_PADDING_X * 2 + (trackWidth || cardWidth);

  // Finish fading the empty shell in before the first face takes over.
  const isEmptyShell = cards.length === 0 && !incomingCard;
  if (isEmptyShell && !forceMount) {
    return null;
  }

  const boxClassName = [
    "devcard-box",
    embedded ? "devcard-box--embedded" : "settlehex-hud-glass",
    !embedded ? "settlehex-hud-glass--compact" : "",
    "inline-flex",
    "origin-bottom-left",
    "relative",
    isEmptyShell ? "devcard-box--empty-shell" : "devcard-box--has-cards",
  ]
    .filter(Boolean)
    .join(" ");

  return (
    <TooltipProvider delay={130} closeDelay={40}>
      <div
        ref={containerRef}
        id={playerId != null ? `p${playerId}-devcards` : undefined}
        className={boxClassName}
        style={{ width: `${Math.round(boxWidth)}px` }}
      >
        <div className="devcard-dock-track"
          style={{ "--dev-card-width": `${cardWidth}px`, height: cardHeightForWidth(cardWidth) }}>
          {dockItems.map((item, index) => (
            <DevCardDockItem
              key={`devcard-dock-${item.type}`}
              item={item}
              left={offsets[index]}
              playerId={playerId}
              activeCardType={activeCardType}
              onPlayCard={onPlayCard}
            />
          ))}
        </div>
      </div>
    </TooltipProvider>
  );
};
