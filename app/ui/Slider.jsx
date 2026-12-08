"use client";

import { useState } from "react";
import { Slider as BaseSlider } from "@base-ui/react/slider";

// Keep drag feedback local. The caller receives a committed value when the
// thumb is released, or immediately for a discrete keyboard adjustment.
export function Slider({ label, value, min, max, unit, disabled = false, onCommit }) {
  const [draft, setDraft] = useState(null);
  const display = draft ?? value;
  return (
    <BaseSlider.Root min={min} max={max} value={display} disabled={disabled}
      onValueChange={setDraft}
      onValueCommitted={(next) => {
        setDraft(null);
        if (next !== value) onCommit(next);
      }}
      className="grid min-w-0 gap-ui-1">
      <div className="flex items-baseline justify-between gap-ui-4">
        <BaseSlider.Label className="type-action-small text-ink-secondary">{label}</BaseSlider.Label>
        <span aria-hidden="true" className="type-section tabular-nums text-ink-primary">{display} {unit}</span>
      </div>
      <BaseSlider.Control className="settlehex-ui-slider-control">
        <BaseSlider.Track className="settlehex-ui-slider-track">
          <BaseSlider.Indicator className="settlehex-ui-slider-fill" />
          <BaseSlider.Thumb className="settlehex-ui-slider-thumb" getAriaValueText={(number) => `${number} ${unit}`} />
        </BaseSlider.Track>
      </BaseSlider.Control>
      <div aria-hidden="true" className="flex justify-between type-caption tabular-nums text-ink-secondary">
        <span>{min}</span><span>{max}</span>
      </div>
    </BaseSlider.Root>
  );
}
