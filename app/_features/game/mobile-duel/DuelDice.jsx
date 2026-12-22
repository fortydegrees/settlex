import React, { useEffect, useState } from "react";
import { useReducedMotion } from "@react-spring/web";
import { Die, TURN_DIE_SIZE } from "../hud/Die";
import { DicePair } from "../hud/TurnControlCluster";
import { useDicePair } from "../hud/useDicePair";
import { SolidDieFaces } from "../hud/SolidDieFaces";

const SETTLE_PAUSE_MS = 250;
const RESULT_HOLD_MS = 500;

export function DuelDice({ effectsBus, diceRoll, dicePosition = "bottom" }) {
  const reducedMotion = useReducedMotion();
  const pauseMs = reducedMotion ? 0 : SETTLE_PAUSE_MS;
  const pair = useDicePair({ effectsBus, initialFaces: diceRoll, enabled: !reducedMotion });
  const rolling = !reducedMotion && pair.some(die => die.rollMs > 0);
  const [left, right] = diceRoll ?? [];
  // A return from replay can mount with a roll already in the log.
  const [atRest, setAtRest] = useState(() => Boolean(diceRoll));
  useEffect(() => {
    if (rolling || !left || !right) {
      setAtRest(false);
      return;
    }
    const timeout = setTimeout(() => setAtRest(true), pauseMs + RESULT_HOLD_MS);
    return () => clearTimeout(timeout);
  }, [rolling, left, right, pauseMs]);
  const keep = dicePosition !== "fade";
  const docked = keep && !rolling && (reducedMotion || atRest);

  return (
    <div className="duel-dice" role="status"
      style={{ "--dice-settle-pause": `${pauseMs}ms` }}
      data-visible={rolling || (!!diceRoll && (keep || !atRest))}
      data-position={docked ? dicePosition : "center"}
      data-rolling={rolling}>
      <span className="sr-only">
        {diceRoll && !rolling ? `Rolled ${left} and ${right}, total ${left + right}` : ""}
      </span>
      <div aria-hidden="true" className="duel-dice__pair">
        {/* Keep the hex numbers from showing through the pips while centred. */}
        <DicePair tone={docked ? "fresh" : "live"}>
          {pair.map((die, i) => (
            <Die key={i} {...(rolling ? die : { face: diceRoll?.[i] ?? die.face })} dieSize={TURN_DIE_SIZE} faceRenderer={SolidDieFaces} />
          ))}
        </DicePair>
      </div>
    </div>
  );
}
