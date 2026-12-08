import { describe, expect, it } from "vitest";
import { registerMatchUnloadWarning } from "../matchUnloadWarning.js";

class BeforeUnloadEvent extends Event {
  // A browser BeforeUnloadEvent has a writable returnValue. Node's Event does not.
  returnValue = "";
}

function attemptsToPreventUnload(target) {
  const event = new BeforeUnloadEvent("beforeunload", { cancelable: true });
  target.dispatchEvent(event);
  return event.defaultPrevented;
}

describe("match unload warning", () => {
  it("requests the native prompt for an active player, including seat zero", () => {
    const target = new EventTarget();
    registerMatchUnloadWarning(target, { playerID: 0, isGameOver: false });

    expect(attemptsToPreventUnload(target)).toBe(true);
  });

  it.each([
    ["a spectator", { playerID: null, isGameOver: false }],
    ["a replay viewer", { playerID: undefined, isGameOver: false }],
    ["an unseated viewer", { playerID: "", isGameOver: false }],
    ["a player after game over", { playerID: "0", isGameOver: true }],
  ])("leaves without a prompt for %s", (_description, match) => {
    const target = new EventTarget();
    registerMatchUnloadWarning(target, match);

    expect(attemptsToPreventUnload(target)).toBe(false);
  });

  it("stops prompting when the live player registration is cleaned up", () => {
    const target = new EventTarget();
    const unregister = registerMatchUnloadWarning(target, {
      playerID: "1",
      isGameOver: false,
    });

    expect(attemptsToPreventUnload(target)).toBe(true);
    unregister();
    expect(attemptsToPreventUnload(target)).toBe(false);
  });
});
