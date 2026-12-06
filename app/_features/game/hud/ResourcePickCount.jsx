import React, { useId } from "react";
import { MinusIcon } from "@heroicons/react/16/solid";
import { Presence } from "../../../ui/Presence";
import { AnimatedCount } from "../cards/AnimatedCount";

export function ResourcePickCount({ count, resource, onRemove, showRemove = false, showCount = true }) {
  const removeId = useId();
  const label = onRemove ? `Remove one ${resource.toLowerCase()}` : undefined;
  const minus = <>
    <span className="resource-minus-disc settlehex-hud-presence rounded-pill" aria-hidden="true" />
    <MinusIcon aria-hidden="true" />
  </>;
  // The count also activates the minus button, keeping the original badge shortcut and one tab stop.
  const Count = onRemove ? "label" : "span";
  return (
    <Presence as="span" show={count > 0} className="resource-count-layer">
      {showCount && <Count className="resource-quantity settlehex-hud-piece-count-badge"
        htmlFor={onRemove ? removeId : undefined} aria-hidden="true"
        style={{ "--quantity-digits": `${String(count).length}ch` }}>
        <AnimatedCount value={count} />
      </Count>}
      {onRemove ? (
        <button id={removeId} type="button" className="resource-minus settlehex-ui-focus rounded-pill"
          data-resource-pick-count="" aria-label={`${label}, ${count} selected`}
          onClick={event => {
            // Return keyboard focus to the bank tile once its last pick disappears.
            const tile = count === 1 && event.detail === 0 ? event.currentTarget.parentElement.previousElementSibling : null;
            onRemove();
            if (tile) requestAnimationFrame(() => tile.focus());
          }}>
          {minus}
        </button>
      ) : showRemove && <span className="resource-minus rounded-pill" aria-hidden="true">{minus}</span>}
    </Presence>
  );
}
