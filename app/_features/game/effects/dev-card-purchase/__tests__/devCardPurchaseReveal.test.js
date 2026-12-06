import { gsap } from "gsap";
import {
  DEV_CARD_3D_FLIP_OVERSHOOT,
  getDevCardFaceShowsAfter,
  getDevCardRevealDurations,
  getVisibleDevCardsDuringReveal,
} from "../devCardPurchaseRevealModel";

describe("devCardPurchaseReveal helpers", () => {
  it("times the reveal chime to the moment the 3D card's face turns into view", () => {
    for (const durations of [getDevCardRevealDurations(), getDevCardRevealDurations(true)]) {
      const faceAt = getDevCardFaceShowsAfter({ durations });
      const flipEase = gsap.parseEase(`back.out(${DEV_CARD_3D_FLIP_OVERSHOOT})`);
      // Edge-on is 90 of the flip's 180 degrees.
      expect(flipEase(faceAt / durations.flip)).toBeCloseTo(0.5, 4);
      expect(faceAt).toBeGreaterThan(0);
      expect(faceAt).toBeLessThan(durations.flip / 2);
    }
  });

  it("times the reveal chime to the face swap in the midpoint flip", () => {
    const durations = getDevCardRevealDurations();
    expect(getDevCardFaceShowsAfter({ durations, flipVariant: "midpoint" })).toBe(durations.flip / 2);
  });

  it("uses the slower staged reveal timings for normal motion", () => {
    expect(getDevCardRevealDurations()).toEqual({
      releasePop: 0.16,
      travelToCenter: 0.58,
      holdAfterTravel: 0.08,
      backReveal: 0.28,
      holdAfterBackReveal: 0.1,
      flip: 0.42,
      holdOnFace: 0.5,
      travelToHand: 0.6,
    });
  });

  it("keeps the visible hand on the pre-purchase snapshot while a pending reveal resolves", () => {
    expect(
      getVisibleDevCardsDuringReveal({
        pendingReveal: {
          playerId: "0",
          beforeCards: ["knight"],
        },
        playerId: "0",
        playerDevCards: ["knight", "monopoly"],
      })
    ).toEqual(["knight"]);
  });

  it("keeps the visible hand on the pre-purchase snapshot while the active reveal is still running", () => {
    expect(
      getVisibleDevCardsDuringReveal({
        activeReveal: {
          playerId: "0",
          beforeCards: ["roadBuilding"],
        },
        playerId: "0",
        playerDevCards: ["roadBuilding", "knight"],
      })
    ).toEqual(["roadBuilding"]);
  });
});
