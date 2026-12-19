"use client";

/* eslint-disable @next/next/no-img-element */
import React, { useContext } from "react";
import { handleThemeImageError } from "../../theme/themes";
import { ResourceDisplayContext } from "../hud/resourceDisplay";
import { resourceArtwork } from "./resourceArtwork";

export function ResourceFace({ resource, themeId, ...props }) {
  const display = useContext(ResourceDisplayContext);
  const { src, fallback } = resourceArtwork(resource, themeId, display);
  return <img key={src} src={src} alt="" draggable={false} data-resource-face={display}
    onError={event => handleThemeImageError(event, fallback)} {...props} />;
}
