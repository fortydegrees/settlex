import { afterEach, expect, it, vi } from "vitest";
import { createEffectBus } from "../../../game/effects/EffectBus";
import { createProductionPreview } from "../productionPreview";

afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });

function start(cards = [{ tileId: 2 }, { tileId: 2 }]) {
  vi.useFakeTimers();
  vi.stubGlobal("document", { hidden: false });
  const bus = createEffectBus();
  const preview = createProductionPreview(() => null);
  const cues = [];
  let finish;
  bus.on("resource:distribution", event => { finish = event.onComplete; });
  bus.on("cue", event => cues.push(event.payload.name));
  const releaseRows = vi.fn();
  preview.present({ payload: { cards, blockedTileIds: [3] }, bus, releaseRows });
  return { finish, releaseRows, cues, preview };
}
it("starts the gap at the last card's completion and releases the payout log then", () => {
  const roll = start();
  vi.advanceTimersByTime(5000);
  expect(roll.cues).toEqual([]);
  roll.finish();
  expect(roll.releaseRows).toHaveBeenCalledOnce();
  vi.advanceTimersByTime(299);
  expect(roll.cues).toEqual([]);
  vi.advanceTimersByTime(1);
  expect(roll.cues).toEqual(["resource:blocked"]);
});
it("plays a blocked-only roll immediately and cancels a pending beat on reset", () => {
  const only = start([]);
  only.finish();
  expect(only.cues).toEqual(["resource:blocked"]);
  const mixed = start();
  mixed.finish();
  mixed.preview.cancel();
  vi.runAllTimers();
  expect(mixed.cues).toEqual([]);
});
