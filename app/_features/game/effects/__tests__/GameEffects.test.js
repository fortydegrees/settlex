import fs from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it, vi } from "vitest";
import { bindGameFeedback } from "../gamePresentation";

describe("GameEffects", () => {
  it("wires distributeCardsFromTile to resource distribution events", () => {
    const path = fileURLToPath(
      new URL("../GameEffects.js", import.meta.url)
    );
    const source = fs.readFileSync(path, "utf8");
    expect(source).toContain("useEffectListener");
    expect(source).toContain("distributeCardsFromTile");
    expect(source).toContain("resource:distribution");
    expect(source).toContain("roll");
    expect(source).toContain("dice:roll");
    expect(source).toContain("planCue(\"dice:roll\")");
    expect(source).toContain("dice:roll:timeline");
    expect(source).toContain("turn:start");
  });

  it("unlocks haptics once and retries audio on gestures and tab return until the game closes", () => {
    vi.stubGlobal("window", new EventTarget());
    vi.stubGlobal("document", new EventTarget());
    const audio = { unlock: vi.fn(), resume: vi.fn() };
    const haptics = { unlock: vi.fn() };
    const dispose = bindGameFeedback(audio, haptics);
    try {
      window.dispatchEvent(new Event("keydown"));
      expect(haptics.unlock).not.toHaveBeenCalled();
      for (const type of ["pointerdown", "click", "pointerdown"]) {
        window.dispatchEvent(new Event(type));
      }
      expect(haptics.unlock).toHaveBeenCalledOnce();
      expect(audio.unlock).toHaveBeenCalledTimes(4);
      document.hidden = true;
      document.dispatchEvent(new Event("visibilitychange"));
      expect(audio.resume).not.toHaveBeenCalled();
      document.hidden = false;
      document.dispatchEvent(new Event("visibilitychange"));
      expect(audio.resume).toHaveBeenCalledOnce();
      dispose();
      window.dispatchEvent(new Event("click"));
      document.dispatchEvent(new Event("visibilitychange"));
      expect(audio.unlock).toHaveBeenCalledTimes(4);
      expect(audio.resume).toHaveBeenCalledOnce();
    } finally {
      dispose();
      vi.unstubAllGlobals();
    }
  });

  it("wires buyDevCardReveal to buyer-only reveal events", () => {
    const path = fileURLToPath(
      new URL("../GameEffects.js", import.meta.url)
    );
    const source = fs.readFileSync(path, "utf8");
    expect(source).toContain("buyDevCardReveal");
    expect(source).toContain("devcard:reveal");
  });

  it("wires Knight dev card play lifecycle effects to public bus events", () => {
    const path = fileURLToPath(
      new URL("../GameEffects.js", import.meta.url)
    );
    const source = fs.readFileSync(path, "utf8");

    expect(source).toContain("devCardPlayStarted");
    expect(source).toContain("devcard:play:start");
    expect(source).toContain("devCardPlayResolved");
    expect(source).toContain("devcard:play:resolve");
  });
});
