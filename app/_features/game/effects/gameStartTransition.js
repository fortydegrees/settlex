export function playGameStartTransition({
  matchID,
  audio,
  bus,
  onStart,
  onComplete,
  opening,
} = {}) {
  const present = (reveal) => {
    if (reveal) bus?.emit?.({ type: "game:opening" });
    bus?.emit?.({
      type: "cue",
      payload: { name: "game:start", ...(onComplete ? { onComplete } : {}) },
    });
  };
  return opening?.ready(matchID, present, () => {
    audio?.unlock?.();
    onStart?.();
  }) ?? false;
}
