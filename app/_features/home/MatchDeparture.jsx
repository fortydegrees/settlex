/* eslint-disable @next/next/no-img-element */
"use client";

import { MatchOpeningScene, OpeningCentre } from "../matches/room/MatchOpeningScene";
import { getBoardLayout } from "../game/board/boardLayout";
import { getHomeDemoLayoutOptions } from "./demo/homeDemoLayout";
import { getPieceSvgPath } from "../theme/pieceAssets";
import { resolveEffectivePlayerColors } from "../theme/playerColorsInGame";
import styles from "./MatchDeparture.module.css";

export function MatchSettlements({ colors, waiting = false }) {
  const pair = resolveEffectivePlayerColors({
    playerIds: ["player", "opponent"],
    preferredColorByPlayerId: { player: colors?.player || "coral", opponent: colors?.opponent || "royal" },
  });
  return (
    <span aria-hidden="true" className={styles.pair} data-waiting={waiting || undefined}>
      <img src={getPieceSvgPath("settlement", pair.player)} alt="" draggable={false} />
      <img src={getPieceSvgPath("settlement", pair.opponent)} alt="" draggable={false} />
    </span>
  );
}

export function MatchDeparture({ children, colors, title }) {
  return (
    <MatchOpeningScene source="home">
      {(live, { width, height }) => {
        const home = getHomeDemoLayoutOptions(width);
        const start = getBoardLayout({ width, height, reservedUiHeight: home.reservedHeight });
        const style = {
          "--home-y": `${home.centerYOffset}px`,
          "--board-scale": start.size ? live.size / start.size : 1,
        };
        return (
          <>
            <div aria-hidden="true" data-board-departure="" className={styles.board} style={style}>{children(home)}</div>
            <div className={`${styles.shade} settlehex-ui-dialog-backdrop backdrop-blur-sm absolute inset-0`} />
            <OpeningCentre className={styles.centre}>
              <div className={`${styles.card} settlehex-ui-pane`} />
              <MatchSettlements colors={colors} />
              <span className={`${styles.title} type-title text-ink-primary`}>{title}</span>
            </OpeningCentre>
          </>
        );
      }}
    </MatchOpeningScene>
  );
}
