import { expect, it, vi } from "vitest";
import { createReplayKeyGate } from "../_features/replay/useReplayKeyRepeat";

function keyboard() {
  let paint;
  const requestFrame = vi.fn(callback => {
    paint = callback;
    return 0;
  });
  const cancelFrame = vi.fn();
  const gate = createReplayKeyGate({ requestFrame, cancelFrame });
  return {
    press: () => gate.allowStep({ repeat: false }),
    repeat: () => gate.allowStep({ repeat: true }),
    paint: () => paint(),
    reset: gate.reset,
    requestFrame,
    cancelFrame,
  };
}

it("accepts separate taps immediately, even while holding an arrow", () => {
  const keys = keyboard();
  expect(keys.press()).toBe(true);
  expect(keys.press()).toBe(true);
  expect(keys.repeat()).toBe(false);
  expect(keys.press()).toBe(true);
});

it("takes one repeated step per paint and never schedules catch-up steps", () => {
  const keys = keyboard();
  expect(keys.press()).toBe(true);
  keys.paint();
  expect(keys.repeat()).toBe(true);
  for (let index = 0; index < 30; index++) expect(keys.repeat()).toBe(false);
  keys.paint();
  expect(keys.requestFrame).toHaveBeenCalledTimes(2);
  expect(keys.repeat()).toBe(true);
});

it("cancels a pending frame when a replay control goes away", () => {
  const keys = keyboard();
  keys.press();
  keys.reset();
  expect(keys.cancelFrame).toHaveBeenCalledWith(0);
  expect(keys.repeat()).toBe(true);
});
