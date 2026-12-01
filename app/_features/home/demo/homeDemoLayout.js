// Keep the title-board clearance and placement-effect coordinates in one tier.
export function getHomeDemoLayoutOptions(viewportWidth) {
  if (viewportWidth < 640) {
    return { reservedHeight: 360, centerYOffset: -44 };
  }
  if (viewportWidth < 760) {
    return { reservedHeight: 276, centerYOffset: -56 };
  }
  return { reservedHeight: 158, centerYOffset: 0 };
}
