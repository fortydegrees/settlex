"use client";

import React from "react";
import { LockClosedIcon } from "@heroicons/react/20/solid";
import { ToggleButton } from "./ToggleButton";
import { Tooltip } from "./Tooltip";
import { cn } from "./cn";

function formatSwatchLabel(option) {
  const rawLabel = option.label ?? option.name ?? option.id;
  const label = String(rawLabel).replace(/[-_]+/g, " ");
  return `Choose ${label} player color`;
}

export function SwatchPicker({
  options,
  value,
  onChange,
  className = "",
  swatchClassName = "",
  disabled = false,
  compact = false,
}) {
  // `compact` sets the twelve colours in two rows of six across the full width,
  // with smaller swatches, for forms that also hold other fields (the profile
  // editor, where they line up with the emoji grid above).
  return (
    <div
      className={cn(
        compact
          ? "grid w-full grid-cols-6 place-items-center gap-ui-2"
          : "mx-auto grid w-fit grid-cols-4 place-items-center gap-x-ui-6 gap-y-ui-5 py-ui-3",
        className
      )}
    >
      {options.map((option) => {
        const isActive = value === option.id;

        const explainUnavailable = option.disabled && Boolean(option.disabledReason);
        const swatch = (
          <ToggleButton
            key={option.id}
            appearance="swatch"
            aria-label={formatSwatchLabel(option)}
            pressed={isActive}
            data-unavailable={option.disabled || undefined}
            aria-disabled={explainUnavailable || undefined}
            disabled={disabled || !onChange || (option.disabled && !explainUnavailable)}
            onPressedChange={() => {
              if (!option.disabled) onChange?.(option.id);
            }}
            className={cn(
              compact ? "h-9 w-9 rounded-pill" : "h-11 w-11 rounded-pill",
              option.swatch,
              swatchClassName
            )}
          >
            {option.disabled !== undefined && (
              <span aria-hidden="true" className="settlehex-ui-swatch-lock">
                <LockClosedIcon className="h-4 w-4" />
              </span>
            )}
          </ToggleButton>
        );
        return option.disabledReason === undefined ? swatch : (
          <Tooltip key={option.id} disabled={disabled || !onChange || !explainUnavailable}
            openOnTouch label={option.disabledReason} className="max-w-[min(18rem,calc(100vw-2rem))] [overflow-wrap:anywhere]">
            {swatch}
          </Tooltip>
        );
      })}
    </div>
  );
}
