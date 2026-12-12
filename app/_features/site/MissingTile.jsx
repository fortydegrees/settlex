"use client";

import React from "react";
import { NumberToken } from "../game/board/Tile";
import { DEFAULT_THEME_ID, getResourceIconPath, getThemedSvgPath, getTileFile } from "../theme/themes";

const tiles = [
  ["Wood", 50, 0], ["Wheat", 150, 0],
  ["Ore", 0, 87], ["Brick", 200, 87],
  ["Sheep", 50, 174], ["Desert", 150, 174],
];

// Keep the dashed outline of the missing hex visible around the zero.
export function MissingTile() {
  return (
    <div aria-hidden="true" className="relative w-56 max-w-full drop-shadow-xl sm:w-72">
      <svg viewBox="-8 -10 316 310" className="block w-full">
        {tiles.map(([resource, x, y]) => (
          <g key={resource} transform={`translate(${x} ${y})`}>
            <image width="100" height="116" href={getThemedSvgPath(DEFAULT_THEME_ID, getTileFile(resource))} />
            {y !== 87 && (
              <image x="29" y="37" width="42" height="42" href={getResourceIconPath(DEFAULT_THEME_ID, resource)} />
            )}
          </g>
        ))}
        <path d="M150 96 192 120 192 170 150 194 108 170 108 120Z"
          stroke="white" fill="none" strokeLinecap="round" strokeWidth="3" strokeDasharray="5 7" />
      </svg>
      <div className="absolute inset-y-0 grid grid-cols-3 place-items-center" style={{ insetInline: `${8 / 316 * 100}%` }}>
        {[4, 0, 4].map((number, index) => (
          <div key={index} className="scale-75 sm:scale-100">
            <NumberToken number={number} size={84} style={{ marginTop: 0 }} />
          </div>
        ))}
      </div>
    </div>
  );
}
