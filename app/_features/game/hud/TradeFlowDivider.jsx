import React, { useLayoutEffect, useRef, useState } from "react";
import { ChevronDoubleDownIcon, ChevronDoubleUpIcon } from "@heroicons/react/20/solid";
import { Presence } from "../../../ui/Presence";
import { STANDARD_RESOURCES } from "../../theme/gameAssets";
import { layoutTradeDivider } from "./tradeDividerLayout";

const emptyDivider = [{ key: "rule-end", type: "rule", left: 0, width: 1 }];
const markerKeys = STANDARD_RESOURCES.flatMap(resource => [`give-${resource}`, `receive-${resource}`]);
const positionStyle = ({ left, width }) => ({ left: `${100 * left}%`, width: `${100 * width}%` });

export function TradeFlowDivider({ give, receive, icons }) {
  const ref = useRef(null);
  const [pieces, setPieces] = useState(emptyDivider);
  useLayoutEffect(() => {
    const divider = ref.current;
    const tiles = divider.parentElement.querySelectorAll("[data-flow-side]");
    if (!tiles.length) {
      setPieces(emptyDivider);
      return;
    }

    function measure() {
      const bounds = divider.getBoundingClientRect();
      if (!bounds.width || !bounds.height) return;
      const anchors = Array.from(tiles, tile => {
        const rect = tile.getBoundingClientRect();
        return {
          side: tile.dataset.flowSide,
          resource: tile.dataset.flowResource,
          x: (rect.left + rect.width / 2 - bounds.left) / bounds.height,
        };
      });
      setPieces(layoutTradeDivider(anchors, bounds.width / bounds.height));
    }

    measure();
    // Card fans resize as art loads. A row can also redistribute the same
    // tiles when its label column appears or disappears.
    const observer = new ResizeObserver(measure);
    observer.observe(divider);
    for (const tile of tiles) {
      observer.observe(tile);
      observer.observe(tile.parentElement);
    }
    return () => observer.disconnect();
  }, [give, receive, icons]);

  return <div ref={ref} className="offer-divider" aria-hidden="true">
    {pieces.map((piece, index) => piece.type === "rule" && (
      <span key={`${pieces[index - 1]?.key ?? "start"}-${piece.key}`} className="settlehex-ui-log-rule" style={positionStyle(piece)} />
    ))}
    {markerKeys.map(key => {
      const marker = pieces.find(piece => piece.key === key);
      const Chevron = marker?.type === "give" ? ChevronDoubleUpIcon : ChevronDoubleDownIcon;
      return <Presence key={key} as="span" show={Boolean(marker)} className="offer-flow-layer">
        {marker && <Chevron className={`offer-flow-marker offer-flow-${marker.type}`} style={positionStyle(marker)} />}
      </Presence>;
    })}
  </div>;
}
