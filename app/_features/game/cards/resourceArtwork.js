import {
  getClassicSvgPath, getResourceIconFile, getThemedSvgPath, RESOURCE_ICON_FILES_BY_RESOURCE,
} from "../../theme/themes";

const BACK = "cards/resource/card_rescardback.svg";

export function isKnownResource(resource) {
  return typeof resource === "string" && Object.hasOwn(RESOURCE_ICON_FILES_BY_RESOURCE, resource);
}

// Only resolve recognised faces. A masked event must never acquire a face
// from a drawer snapshot, the theme or another player's hand.
export function resourceArtwork(resource, themeId, display) {
  const file = !isKnownResource(resource) ? BACK
    : display === "cards" ? `cards/resource/card_${resource.toLowerCase()}.svg` : getResourceIconFile(resource);
  const src = getThemedSvgPath(themeId, file);
  const classic = getClassicSvgPath(file);
  return { src, fallback: src === classic ? getClassicSvgPath(BACK) : classic };
}
