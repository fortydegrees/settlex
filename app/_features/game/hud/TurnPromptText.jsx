import React, { useEffect, useState } from "react";

function PromptLabel({ step }) {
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

// A fast opponent can roll and end their turn one animation frame apart.
// Hold a change of commentary briefly while the same opponent is on screen.
function OpponentPrompt({ name, nameSuffix, text }) {
  const [shown, setShown] = useState({ nameSuffix, text });
  useEffect(() => {
    if (shown.text === text && shown.nameSuffix === nameSuffix) return;
    const timer = window.setTimeout(() => setShown({ nameSuffix, text }), 120);
    return () => window.clearTimeout(timer);
  }, [nameSuffix, text, shown]);

  return <PromptLabel step={{ ...shown, name, tone: "default" }} />;
}

export function TurnPromptText({ step }) {
  if (step.name && step.tone === "default") {
    return <OpponentPrompt key={step.name} name={step.name} nameSuffix={step.nameSuffix} text={step.text} />;
  }
  return <PromptLabel step={step} />;
}
