import { useCallback, useEffect } from "react";
import { useEffectListener } from "bgio-effects/react";
import { useDie } from "./Die";
import { buildDiceAnimationPair } from "./diceAnimationPlan";

// Both seats use the same roll event and sound timings. Release a held log
// entry only once both dice have settled, even if their durations differ.
export function useDicePair({ effectsBus, initialFaces, enabled }) {
  const [first, rollFirst] = useDie(initialFaces?.[0]);
  const [second, rollSecond] = useDie(initialFaces?.[1]);

  const play = useCallback(({ dice, timeline, onComplete }) => {
    if (!enabled || !Array.isArray(dice) || dice.length < 2) {
      onComplete?.();
      return;
    }
    const [left, right] = buildDiceAnimationPair({ dice, timeline });
    let remaining = 2;
    const settled = () => {
      if (--remaining === 0) onComplete?.();
    };
    rollFirst(left, settled);
    rollSecond(right, settled);
  }, [enabled, rollFirst, rollSecond]);

  useEffect(() => effectsBus?.on("dice:roll:timeline", ({ payload, onComplete }) => {
    play({ ...payload, onComplete });
  }), [effectsBus, play]);

  useEffectListener("roll", dice => {
    if (!effectsBus) play({ dice });
  }, [effectsBus, play]);

  return [first, second];
}
