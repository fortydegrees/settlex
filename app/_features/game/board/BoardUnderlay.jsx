import React from "react";
import { getBoardUnderlayPath } from "../../theme/themes";
import {
  BOARD_UNDERLAY_DESIGN_SIZE,
  BOARD_UNDERLAY_VIEWBOX,
} from "./boardUnderlayGeometry";
import { getBoardUnderlayFrame } from "./boardUnderlayLayout";

export function BoardUnderlay({ center, size, themeId }) {
  const frame = getBoardUnderlayFrame({
    center,
    size,
    viewBox: BOARD_UNDERLAY_VIEWBOX,
    designSize: BOARD_UNDERLAY_DESIGN_SIZE,
  });

  return (
    <img
      src={getBoardUnderlayPath(themeId)}
      alt=""
      aria-hidden={true}
      data-board-coastline=""
      data-testid="board-underlay"
      draggable={false}
      loading="eager"
      fetchPriority="high"
      style={{
        position: "absolute",
        left: frame.left,
        top: frame.top,
        width: frame.width,
        height: frame.height,
        pointerEvents: "none",
        userSelect: "none",
        opacity: 1,
      }}
    />
  );
}
