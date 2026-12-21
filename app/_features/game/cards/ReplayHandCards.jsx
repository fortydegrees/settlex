import React from "react";
import Image from "../../../ui/NextImage";
import { Tooltip, TooltipProvider } from "../../../ui/Tooltip";
import { ResourceHand } from "./ResourceHand";
import { getBadgeClasses } from "./CardStackStyles";
import { CardStack } from "./CardStack";
import { DevCardDisplay } from "./DevCardDisplay";
import { DEV_CARD_SVGS, DEV_CARD_TEXT } from "./devCardDisplayUtils";
import { RESOURCE_ICON_FILES_BY_RESOURCE } from "../../theme/themes";
import resCardBackIcon from "../../../../public/svgs/cards/resource/card_rescardback.svg";
import devCardBackIcon from "../../../../public/svgs/cards/development/card_devcardback.svg";

// A scrollable one-card window can hide every group after the first.
function RevealedDevelopmentCards({ cards, playerId }) {
  if (cards.length === 1) return <DevCardDisplay cards={cards} playerId={playerId} embedded />;
  const types = [...new Set(cards)];
  const groups = types.map(type => ({
    type, label: DEV_CARD_TEXT[type].name, count: cards.filter(card => card === type).length,
  }));
  const list = groups.map(({ type, label, count }) => (
    <span className="flex items-center gap-ui-2" key={type}>
      <Image src={DEV_CARD_SVGS[type]} width={24} height={33} className="h-auto" alt="" />
      <span className="flex-1">{label}</span> ×{count}
    </span>
  ));
  return (
    <TooltipProvider delay={130}>
      <Tooltip label={<span className="grid gap-ui-1">{list}</span>} side="bottom" openOnTouch
        triggerAriaLabel={groups.map(({ label, count }) => `${count} ${label}`).join(", ")}>
        <button type="button" id={`p${playerId}-devcards`}
          className="settlehex-ui-focus settlehex-ui-motion-feedback relative grid h-[4.5rem] w-[3.25rem] place-items-center rounded-small hover:bg-surface-hover">
          {types.map((type, index) => (
            <Image key={type} src={DEV_CARD_SVGS[type]} alt="" width={39} height={54}
              className="absolute h-auto" style={{ left: types.length === 1 ? 6 : index * 13 / (types.length - 1) }} />
          ))}
          <span className={getBadgeClasses("default", "inset")}>{cards.length}</span>
        </button>
      </Tooltip>
    </TooltipProvider>
  );
}

export function ReplayHandCards({ player, themeId, compact = false }) {
  const resources = Object.keys(RESOURCE_ICON_FILES_BY_RESOURCE);
  const counts = Object.fromEntries(resources.map((resource) => [resource, 0]));
  let unknownResources = 0;
  for (const resource of player.resources ?? []) {
    if (Object.hasOwn(counts, resource)) counts[resource] += 1;
    else unknownResources += 1;
  }
  const devCards = player.devCards ?? [];
  const knownDevCards = devCards.filter((card) => Object.hasOwn(DEV_CARD_SVGS, card));
  const unknownDevCards = devCards.length - knownDevCards.length;

  // Resources never scroll out of view. Extra cards have a separate bounded bay.
  return (
    <div aria-label={`${player.name ?? "Player"} hand`} className={`replay-hand ${compact ? "replay-hand--compact" : ""}`}>
      <div id={`p${player.id}-resources`} className="replay-hand__resources" aria-label="Resource cards">
        <ResourceHand readOnly compact={compact} playerId={player.id} counts={counts}
          hasUnknown={unknownResources > 0} themeId={themeId} />
      </div>
      {(unknownResources > 0 || devCards.length > 0) && (
        <div tabIndex={0} onKeyDown={(event) => event.stopPropagation()} className="replay-hand__extra settlehex-ui-focus" aria-label="Additional hand cards">
          {unknownResources > 0 && <CardStack count={unknownResources} src={resCardBackIcon} alt="Unknown resource cards" />}
          {devCards.length > 0 && (
            <div className="flex shrink-0 items-center gap-ui-3" aria-label="Development cards">
              {knownDevCards.length > 0 && <RevealedDevelopmentCards cards={knownDevCards} playerId={player.id} />}
              {unknownDevCards > 0 && (
                <div title="These card identities are unavailable in this recording.">
                  <CardStack count={unknownDevCards} src={devCardBackIcon} alt="Development card identity unavailable in this recording" />
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
