import React from "react";
import { tilePixelVector, getNodeDelta, SQRT3 } from "./coordinates";
import { Piece } from "./Piece";
import { getClassicSvgPath, getThemedSvgPath } from "../../theme/themes";
import { getPieceSvgFile } from "../../theme/pieceAssets.js";


function NodeImpl({
  tileId, //tileId
  nodeId,
  ownerId,
  center,
  size,
  coordinate,
  direction,
  buildingType,
  buildingColor,
  themeId,
  flashing,
  onClick,
}) {
  //TOD remove this, just calculate it once in Board
  const [centerX, centerY] = center;
  const w = SQRT3 * size;
  const h = 2 * size;
  const [tileX, tileY] = tilePixelVector(coordinate, size, centerX, centerY);
  const [deltaX, deltaY] = getNodeDelta(direction, w, h);
  const x = tileX + deltaX;
  const y = tileY + deltaY;

  const width = size * 0.45;
  const height = size * 0.45;
  //onClick:
  //place settlement
    //then either do immediate road, or not
  //upgrade settlement to city
  //other CK stuff
  const buildingFile = getPieceSvgFile(buildingType, buildingColor);
  const buildingSVG = getThemedSvgPath(themeId, buildingFile);
  const buildingSVGFallback = getClassicSvgPath(buildingFile);
  return (
//TODO: make this better
        <Piece
          ownerId={ownerId}
          nodeId={nodeId}
          highlight={flashing}
          buildingSVG={buildingSVG}
          buildingSVGFallback={buildingSVGFallback}
          size={size * 0.8} //this should really be in Piece.js
          left={x}
          top={y}
        />
  );
}

export const Node = React.memo(NodeImpl);
