import { afterEach, expect, it, vi } from "vitest";
import { Howl } from "howler";
import { loadPressSound, playPressSound } from "./pressSounds";
import { loadUiCue, playUiCue } from "./uiCues";

vi.mock("howler", () => ({
  Howl: vi.fn(() => ({ play: vi.fn(), rate: vi.fn() }))
}));

afterEach(() => vi.unstubAllGlobals());

it("respects mute when priming lobby and button sounds and when reusing a loaded sound", async () => {
  let muted = true;
  const localStorage = { getItem: key => key === "settlehex:audioMuted" ? String(muted) : null };
  vi.stubGlobal("window", { localStorage });
  expect(loadUiCue("lobby:join")).toBeNull();
  expect(loadUiCue("chat:message")).toBeNull();
  expect(loadPressSound("low-thumps")).toBeNull();
  expect(Howl).not.toHaveBeenCalled();

  muted = false;
  const join = await loadUiCue("lobby:join");
  const button = await loadPressSound("low-thumps");
  playUiCue("lobby:join");
  playPressSound("low-thumps");
  await Promise.resolve();
  muted = true;
  playUiCue("lobby:join");
  playPressSound("low-thumps");
  await Promise.resolve();
  expect(join.play).toHaveBeenCalledOnce();
  expect(button.play).toHaveBeenCalledOnce();
  expect(Howl).toHaveBeenCalledTimes(2);
});
