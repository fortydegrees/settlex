/* eslint-disable @next/next/no-img-element */
import React from "react";
import { getClassicSvgPath, getResourceIconFile, getThemedSvgPath, handleThemeImageError } from "../../theme/themes";

export function drawerResourceFile(resource, icons) {
  return icons ? getResourceIconFile(resource) : `cards/resource/card_${resource.toLowerCase()}.svg`;
}

export function DrawerResourceFace({ resource, themeId, icons, ...props }) {
  const file = drawerResourceFile(resource, icons);
  return <img src={getThemedSvgPath(themeId, file)} alt="" draggable={false}
    onError={event => handleThemeImageError(event, getClassicSvgPath(file))} {...props} />;
}
