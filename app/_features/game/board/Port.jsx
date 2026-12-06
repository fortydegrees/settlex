import React, { useLayoutEffect, useRef, useState } from "react";
import "./Port.css";
import { getPlayerNameHex } from "../../theme/playerColors.js";
import {
  getClassicPortIconPath,
  getPortIconPath,
  handleThemeImageError,
} from "../../theme/themes.js";
import { getPortRenderModel } from "./portLayout.js";

export function getPortOwnerColor(tile, buildingsByNodeId, playerViewMap) {
  for (const nodeId of Object.values(tile.nodes ?? {})) {
    const building = buildingsByNodeId?.[nodeId];
    if (building) return playerViewMap[building.ownerId]?.color;
  }
}

function PortImpl({
  coordinate,
  size = 30,
  boardCenter,
  tile,
  ownerColor,
  animateClaims = false,
  themeId,
}) {
  const model = getPortRenderModel({
    coordinate,
    size,
    boardCenter,
    direction: tile.direction,
  });
  const isGenericPort = tile.resource === "Any";
  const rateLabel = isGenericPort ? "3:1" : "2:1";
  const rateLabelFontSize = Math.round(size * 0.14);
  const iconSrc = getPortIconPath(themeId, tile.resource);
  const iconFallbackSrc = getClassicPortIconPath(tile.resource);
  const ownerTint = ownerColor && getPlayerNameHex(ownerColor);
  const owned = Boolean(ownerTint);
  const previouslyOwned = useRef(owned);
  const [arriving, setArriving] = useState(false);
  useLayoutEffect(() => {
    setArriving(animateClaims && owned && !previouslyOwned.current && !document.hidden);
    previouslyOwned.current = owned;
  }, [animateClaims, owned]);

  const markerChildren = [
    <div key="water" className="portMarkerWater" />,
    <div key="inner" className="portMarkerInner" />,
    iconSrc ? (
      <img
        key="icon"
        className="portMarkerIcon"
        src={iconSrc}
        alt=""
        draggable={false}
        onError={(event) => handleThemeImageError(event, iconFallbackSrc)}
      />
    ) : null,
  ];

  return (
    <div
      data-testid="port-layer"
      className="portLayer"
      style={model.marker}
      data-port-arriving={arriving ? "" : undefined}
      onAnimationEnd={arriving ? () => setArriving(false) : undefined}
    >
      <div
        data-testid="port-marker"
        className={ownerTint ? "portMarker portMarkerOwned" : "portMarker"}
        style={ownerTint ? { "--port-owner": ownerTint } : undefined}
      >
        {markerChildren}
      </div>
      <div
        data-testid="port-badge"
        className="portBadge"
        style={{
          left: model.badge.left - model.marker.left,
          top: model.badge.top - model.marker.top,
          width: model.badge.width,
          height: model.badge.height,
          fontSize: `${rateLabelFontSize}px`,
        }}
      >
        {rateLabel}
      </div>
    </div>
  );
}

export const Port = React.memo(PortImpl);
