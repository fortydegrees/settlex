import { afterEach, expect, it, vi } from "vitest";
import { gsap } from "gsap";
import { createEffectBus } from "../EffectBus";
import { createGamePresentation } from "../gamePresentation";
import { createRollDistribution } from "../rollDistribution";

const scopes = [];
afterEach(() => scopes.splice(0).forEach(scope => scope.destroy()));

function start(cards = [{ tileId: 1 }, { tileId: 1 }], blockedTileIds = [2]) {
  const bus = createEffectBus();
  const presentation = createGamePresentation();
  scopes.push(presentation);
  const distribution = createRollDistribution({ bus, presentation });
  const releaseRows = vi.fn();
  const sound = vi.fn();
  const flash = vi.fn();
  const after = vi.spyOn(presentation, "after");
  bus.on("cue", ({ payload }) => sound(payload.name));
  bus.on("resource:blocked", ({ payload }) => flash(payload));
  let land;
  bus.on("resource:distribution", event => { land = event.onComplete; });
  distribution.beginRoll(940);
  distribution.present({ cards, blockedTileIds }, releaseRows);
  return { land, releaseRows, sound, flash, after, presentation, distribution };
}

it("releases the payout log at landing and gives the block its own beat afterward", () => {
  const roll = start();
  expect(roll.after).not.toHaveBeenCalled();
  expect(roll.sound).not.toHaveBeenCalled();
  roll.land();
  expect(roll.releaseRows).toHaveBeenCalledOnce();
  expect(roll.after).toHaveBeenCalledWith(0.3, expect.any(Function));
  expect(roll.flash).not.toHaveBeenCalled();
  expect(roll.sound).not.toHaveBeenCalled();
  roll.presentation.finish();
  roll.presentation.finish();
  expect(roll.flash).toHaveBeenCalledWith([2]);
  expect(roll.sound.mock.calls).toEqual([["resource:blocked"]]);
});

it("waits for the dice on a blocked-only roll and stays quiet on an ordinary payout", () => {
  const only = start([]);
  only.land();
  expect(only.after).toHaveBeenCalledWith(0.94, expect.any(Function));
  only.presentation.finish();
  expect(only.sound).toHaveBeenCalledOnce();
  const ordinary = start([{ tileId: 1 }], []);
  ordinary.land();
  expect(ordinary.releaseRows).toHaveBeenCalledOnce();
  expect(ordinary.after).not.toHaveBeenCalled();
});

it("drops a superseded, unmounted or suspended roll without a stale flash or sound", () => {
  for (const cancel of [
    roll => roll.distribution.beginRoll(800),
    roll => roll.presentation.destroy(),
    roll => roll.presentation.finish({ silent: true })
  ]) {
    const roll = start();
    roll.land();
    cancel(roll);
    roll.presentation.finish();
    expect(roll.sound).not.toHaveBeenCalled();
    expect(roll.flash).not.toHaveBeenCalled();
  }
});

it("finishes the pending beat as part of a background flush", () => {
  const roll = start();
  roll.presentation.run(() => { gsap.to({}, { duration: 2, onComplete: roll.land }); });
  roll.presentation.finish();
  expect(roll.sound).toHaveBeenCalledOnce();
});
