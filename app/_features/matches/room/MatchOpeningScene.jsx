"use client";

import { createPortal } from "react-dom";
import useWindowSize from "../../../../lib/client/useWindowSize";
import { getBoardLayout } from "../../game/board/boardLayout";
import { SETTLEHEX_TABLE_BACKGROUND } from "../../theme/backgrounds";
import styles from "./MatchOpeningScene.module.css";

// Use the live board's centre and tile size for the last frame of either
// departure. The portal sits above any closing dialogs on the old page.
export function MatchOpeningScene({ source, children }) {
  const { width, height, isMeasured } = useWindowSize();
  if (!isMeasured) return null;
  const layout = getBoardLayout({ width, height, reservedUiHeight: width < 640 ? 0 : undefined });
  return createPortal(
    <div data-match-opening={source} role="status"
      className={`${styles[source]} settlehex-ui-layer-status fixed inset-0 overflow-hidden select-none`}
      style={{ "--hex": `${layout.size}px` }}>
      <div className={`${styles.ocean} absolute inset-0`} style={{ background: SETTLEHEX_TABLE_BACKGROUND }} />
      {children(layout, { width, height })}
      <span className={`${styles.connecting} settlehex-ui-pane type-action-small px-ui-4 py-ui-2`}>
        Connecting…
      </span>
    </div>, document.body
  );
}

export function OpeningCentre({ children, className = "" }) {
  return (
    <div className={`${styles.centre} ${className}`}>
      <div className={styles.marker} />
      {children}
    </div>
  );
}
