import React, { createContext, useContext, useId } from "react";

export const DEFAULT_DICE_PROMPT = "pulse-only";
export const DicePromptContext = createContext(DEFAULT_DICE_PROMPT);

// Each resting die is 100 units wide before projection. The 24px HUD gap
// places their centres 148 units apart. Join only the outside faces at the waist.
const pairOutline = [
  "M 0 -80 Q 6 -80 15 -73 L 58 -31 Q 70 -19 74 -9",
  "Q 78 -19 90 -31 L 133 -73 Q 148 -87 163 -73",
  "L 206 -31 Q 222 -15 222 -6 L 222 6 Q 222 16 207 31",
  "L 163 73 Q 148 87 133 73 L 89 31 Q 78 20 74 10",
  "Q 70 20 59 31 L 15 73 Q 0 87 -15 73",
  "L -59 31 Q -74 16 -74 6 L -74 -6 Q -74 -15 -58 -31",
  "L -15 -73 Q -6 -80 0 -80 Z"
].join(" ");

export function RollReadyPair() {
  const style = useContext(DicePromptContext);
  const id = useId();
  if (style === "pulse-only") return null;
  const edge = id + "-edge";
  const mask = id + "-mask";
  const light = id + "-light";
  return (
    <svg key={style} className="dice-pair-prompt" data-cue={style} viewBox="-50 -50 248 100" preserveAspectRatio="none" aria-hidden="true">
      <defs>
        <path id={edge} d={pairOutline} />
        {style === "glide" && <>
          <mask id={mask} maskUnits="userSpaceOnUse" x="-90" y="-95" width="330" height="190">
            <use href={`#${edge}`} stroke="white" strokeWidth="8" />
          </mask>
          <radialGradient id={light}>
            <stop offset="14%" stopColor="white" />
            <stop offset="42%" stopColor="#fff4cd" stopOpacity=".85" />
            <stop offset="85%" stopColor="#e0f2fe" stopOpacity=".25" />
            <stop offset="100%" stopColor="#e0f2fe" stopOpacity="0" />
          </radialGradient>
        </>}
      </defs>
      {style !== "glide" && (
        <use className="dice-pair-prompt__glow" href={`#${edge}`} fill="white" stroke="white" strokeWidth="15" />
      )}
      <use href={`#${edge}`} stroke="white" strokeOpacity=".72" strokeWidth="4" />
      {style === "glide" && (
        <g mask={`url(#${mask})`} className="dice-pair-prompt__glint">
          <circle r="43" fill={`url(#${light})`}>
            <animateMotion dur="6.2s" repeatCount="indefinite">
              <mpath href={`#${edge}`} />
            </animateMotion>
          </circle>
        </g>
      )}
    </svg>
  );
}
