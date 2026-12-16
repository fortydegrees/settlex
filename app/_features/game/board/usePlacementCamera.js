import { useSyncExternalStore } from "react";
import { useTransformContext } from "react-zoom-pan-pinch";

// The preview is a portal, outside the transformed board. Read the scale
// when it mounts (even after a zoom) and leave the rest of the HUD alone.
export function usePlacementCamera() {
  const camera = useTransformContext();
  const boardViewportScale = useSyncExternalStore(
    camera.onChange, () => camera.transformState.scale, () => 1
  );
  return { boardViewportScale, onCameraChange: camera.onChange };
}
