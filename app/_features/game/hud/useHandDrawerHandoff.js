import { useLayoutEffect, useRef, useState } from "react";

// The hand keeps its drawer geometry and the dock stays inert until the
// actual exit finishes. Reopening interrupts the wait, including mid-slide.
export function useHandDrawerHandoff(liveKind) {
  const motionRef = useRef(null);
  const [heldKind, setHeldKind] = useState(liveKind);
  useLayoutEffect(() => {
    if (liveKind) {
      setHeldKind(liveKind);
      return;
    }
    if (!heldKind) return;
    const slide = motionRef.current;
    const transition = slide?.getAnimations?.().find(animation => animation.transitionProperty === "transform");
    if (!transition) {
      setHeldKind(undefined);
      return;
    }
    let current = true;
    const release = () => { if (current) setHeldKind(undefined); };
    transition.finished.then(release, release);
    return () => { current = false; };
  }, [liveKind, heldKind]);
  return { handDrawer: liveKind ?? heldKind, motionRef };
}
