import React from "react";

export function TurnPromptText({ step }) {
  return (
    <span className="turn-prompt-text inline-flex min-w-0 max-w-full items-baseline" data-step-tone={step.tone}>
      {step.name && (
        <span className="inline-flex min-w-0 max-w-full" title={step.name}>
          <span className="truncate">{step.name}</span>{step.nameSuffix}
        </span>
      )}
      {step.name && " "}
      <span className={step.name ? "turn-prompt-text__action" : undefined}>{step.text}</span>
    </span>
  );
}
