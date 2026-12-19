import { gsap } from "gsap";
import {
  DEV_CARD_FLIP_EASE,
  DEV_CARD_REVEAL_CHIME_LEAD,
  getDevCardFaceShowsAfter,
  getDevCardRevealDelayMs,
  getDevCardRevealDurations,
  getVisibleDevCardsDuringReveal,
} from "../devCardPurchaseRevealModel";

describe("devCardPurchaseReveal helpers", () => {
  it("counts the wait for the purchase result towards the dock press only once", () => {
    const purchase = { startedAtMs: 1000, launchDelayMs: 320 };
    const immediate = getDevCardRevealDelayMs(purchase, 1000);
    expect(immediate).toBeGreaterThan(80);
    expect(getDevCardRevealDelayMs(purchase, 1080)).toBe(immediate - 80);
    expect(getDevCardRevealDelayMs(purchase, 1800)).toBe(0);
    const accepted = { ...purchase, confirmedAtMs: 1800 };
    const payment = getDevCardRevealDelayMs(accepted, 1800);
    expect(payment).toBeGreaterThan(0);
    expect(getDevCardRevealDelayMs(accepted, 1800 + payment)).toBe(0);
  });

  it("times the reveal chime to the moment the 3D card's face turns into view", () => {
    const durations = getDevCardRevealDurations();
    const faceAt = getDevCardFaceShowsAfter({ durations });
    const flipEase = gsap.parseEase(DEV_CARD_FLIP_EASE);
    // Edge-on is 90 of the flip's 180 degrees.
    expect(flipEase(faceAt / durations.flip)).toBeCloseTo(0.5, 4);
    expect(faceAt).toBe(durations.flip / 2);
  });

  it("shows a stationary purchase on the chime under reduced motion", () => {
    const durations = getDevCardRevealDurations(true);
    expect(durations).toMatchObject({
      releasePop: 0, travelToCenter: 0, flip: 0, travelToHand: 0,
    });
    expect(durations.holdAfterBackReveal + getDevCardFaceShowsAfter({ durations })).toBe(DEV_CARD_REVEAL_CHIME_LEAD);
    expect(durations.holdOnFace).toBeGreaterThan(0);
  });

  it("times the reveal chime to the face swap in the midpoint flip", () => {
    const durations = getDevCardRevealDurations();
    expect(getDevCardFaceShowsAfter({ durations, flipVariant: "midpoint" })).toBe(durations.flip / 2);
  });

  it("pauses on the emblem, the back and the revealed face before returning", () => {
    const durations = getDevCardRevealDurations();
    expect(durations.holdAfterTravel).toBeGreaterThan(0);
    expect(durations.holdAfterBackReveal).toBeGreaterThan(0);
    expect(durations.holdOnFace).toBeGreaterThan(durations.flip);
    expect(durations.travelToHand).toBeGreaterThan(0);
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
