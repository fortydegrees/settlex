/* eslint-disable @next/next/no-img-element -- the same settlement SVGs shown on the two avatars. */
"use client";

import { BoardUnderlay } from "../../game/board/BoardUnderlay";
import { getHexCorners, STANDARD_BOARD_LAND_COORDS } from "../../game/board/boardUnderlayGeometry";
import { MatchOpeningScene, OpeningCentre } from "../room/MatchOpeningScene";
import styles from "./LobbyMatchDeparture.module.css";

// Snapshot viewport coordinates before Next can unmount or scroll the room.
// The desktop seats are side by side, phone seats are stacked.
export function measureLobbySettlements(stage) {
  return Array.from(stage?.querySelectorAll("[data-lobby-settlement]") ?? [], (image) => {
    const { left, top, width, height } = image.getBoundingClientRect();
    return { src: image.getAttribute("src"), x: left + width / 2, y: top + height / 2, width };
  });
}

function EmptyIsland({ layout }) {
  const { center, size } = layout;
  return (
    <div aria-hidden="true" className={styles.island}>
      <BoardUnderlay center={center} size={size} />
      <svg className="absolute inset-0 h-full w-full">
        {STANDARD_BOARD_LAND_COORDS.map(coord => (
          <polygon key={coord.join(",")} points={getHexCorners(coord, size, center).join(" ")} />
        ))}
      </svg>
    </div>
  );
}

function FlyingSettlement({ piece, layout, side }) {
  const [cx, cy] = layout.center;
  const size = layout.size * .81;
  if (!size) return null;
  // A player can scroll past both avatars to ready up or chat. In that
  // case bring the pieces in separately from the edge they disappeared over.
  const y = piece.y - cy;
  const limit = cy + piece.width / 2;
  const outside = Math.abs(y) > limit;
  const style = {
    width: size,
    "--x": `${piece.x - cx + (outside ? side * piece.width : 0)}px`,
    "--y": `${Math.max(-limit, Math.min(y, limit))}px`,
    "--lift": outside ? "0px" : "24px",
    "--scale": piece.width / size,
    "--side": side,
  };
  return <img className={styles.piece} src={piece.src} alt="" draggable={false} style={style} />;
}

export function LobbyMatchDeparture({ pieces }) {
  return (
    <MatchOpeningScene source="lobby">
      {layout => (
        <>
          <span className="sr-only">Game starting</span>
          <EmptyIsland layout={layout} />
          <OpeningCentre>
            {pieces.map((piece, index) => (
              <FlyingSettlement key={piece.src} piece={piece} layout={layout} side={index ? 1 : -1} />
            ))}
          </OpeningCentre>
        </>
      )}
    </MatchOpeningScene>
  );
}
