// Keep the title-board clearance and placement-effect coordinates in one tier.
export function getHomeDemoLayoutOptions(viewportWidth) {
  if (viewportWidth < 540) {
    return { reservedHeight: 346, centerYOffset: -61 };
  }
  if (viewportWidth < 640) {
    return { reservedHeight: 194, centerYOffset: 15 };
  }
  if (viewportWidth < 768) {
    return { reservedHeight: 218, centerYOffset: 19 };
  }
  return { reservedHeight: 172, centerYOffset: -10 };
}
