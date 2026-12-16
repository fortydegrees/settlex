import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createMatchOpening, queueMatchOpening } from "../matchOpening";
import { playGameStartTransition } from "../../../game/effects/gameStartTransition";

describe("starting a confirmed game", () => {
  beforeEach(() => vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "performance"] }));
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it.each([
    { hidden: false, reduced: false, animate: true },
    { hidden: true, reduced: false, animate: false },
    { hidden: false, reduced: true, animate: false },
  ])("queues the cue once and respects visibility and motion preferences %o", ({ hidden, reduced, animate }) => {
    vi.stubGlobal("window", {
      get sessionStorage() { throw new Error("Storage denied"); },
      matchMedia: () => ({ matches: reduced }),
    });
    vi.stubGlobal("document", { hidden });
    const render = vi.fn();
    const opening = createMatchOpening(render);
    const bus = { emit: vi.fn() };
    const play = () => playGameStartTransition({ opening, matchID: "friends", bus });
    queueMatchOpening(opening, "friends", "flight", "/lobby/table");
    opening.route("/lobby/table");
    expect(render.mock.calls).toEqual(animate ? [["flight"]] : []);
    opening.enter("friends");
    opening.route("/g/friends");
    expect(play()).toBe(true);
    expect(play()).toBe(false);
    if (animate) {
      expect(bus.emit).not.toHaveBeenCalled();
      vi.advanceTimersByTime(520);
      opening.presented();
    }
    expect(bus.emit.mock.calls.map(([event]) => event.payload?.name ?? event.type))
      .toEqual(animate ? ["game:opening", "game:start"] : ["game:start"]);
    expect(play()).toBe(false);
    expect(vi.getTimerCount()).toBe(0);
  });
});

describe("opening the live board", () => {
  let opening, render, show;
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "performance"] });
    render = vi.fn();
    show = vi.fn();
    opening = createMatchOpening(render);
    opening.begin("duel", "departing board");
  });
  afterEach(() => vi.useRealTimers());

  it("keeps the flight above its own lobby, then hands it to that game's board", () => {
    opening.begin("friends", "pieces", "/lobby/table");
    opening.route("/lobby/table");
    expect(render).toHaveBeenLastCalledWith("pieces");
    opening.enter("friends");
    opening.route("/g/friends");
    opening.ready("friends", show);
    vi.runAllTimers();
    opening.presented();
    expect(show.mock.calls).toEqual([[true]]);

    opening.begin("again", "pieces", "/lobby/table");
    opening.route("/lobby/elsewhere");
    expect(render).toHaveBeenLastCalledWith(null);
    expect(vi.getTimerCount()).toBe(0);
  });

  it("keeps the departure across navigation, then reveals a fast board exactly once", () => {
    opening.enter("duel");
    opening.route("/g/duel");
    opening.ready("duel", show);
    expect(render).toHaveBeenLastCalledWith("departing board");
    expect(show).not.toHaveBeenCalled();
    vi.advanceTimersByTime(700);
    expect(render).toHaveBeenLastCalledWith(null);
    expect(show).not.toHaveBeenCalled();
    opening.presented();
    opening.presented();
    expect(show).toHaveBeenCalledWith(true);
    expect(show).toHaveBeenCalledTimes(1);
    expect(vi.getTimerCount()).toBe(0);
  });

  it("does not add a second wait after a slow connection", () => {
    vi.advanceTimersByTime(14000);
    opening.enter("duel");
    opening.route("/g/duel");
    opening.ready("duel", show);
    opening.presented();
    expect(show).toHaveBeenCalledWith(true);
    expect(vi.getTimerCount()).toBe(0);
  });

  it("settles a hidden tab without replaying the ripple or losing the start cue", () => {
    opening.ready("duel", show);
    opening.skip();
    vi.runAllTimers();
    expect(show.mock.calls).toEqual([[false]]);
    expect(render).toHaveBeenLastCalledWith(null);
  });

  it("keeps just the cue when motion is skipped before the board is ready", () => {
    opening.skip();
    expect(render).toHaveBeenLastCalledWith(null);
    opening.enter("duel");
    opening.route("/g/duel");
    expect(opening.ready("duel", show)).toBe(true);
    expect(show.mock.calls).toEqual([[false]]);
    expect(vi.getTimerCount()).toBe(0);
  });

  it("discards a sound-only start when navigating away or leaving the player", () => {
    opening.begin("friends", null);
    opening.route("/other");
    expect(opening.ready("friends", show)).toBe(false);
    opening.begin("friends", null);
    const leave = opening.enter("friends");
    leave();
    expect(opening.ready("friends", show)).toBe(false);
    expect(show).not.toHaveBeenCalled();
    expect(vi.getTimerCount()).toBe(0);
  });

  it("clears the layer on an unavailable route, departure or timeout", () => {
    opening.route("/g/duel");
    expect(render).toHaveBeenLastCalledWith(null);
    opening.begin("two", "two");
    opening.enter("two");
    opening.ready("two", show);
    opening.route("/");
    vi.runAllTimers();
    expect(show).not.toHaveBeenCalled();
    opening.begin("three", "three");
    opening.enter("three");
    vi.advanceTimersByTime(15000);
    expect(render).toHaveBeenLastCalledWith(null);
    opening.ready("three", show);
    expect(show).toHaveBeenCalledWith(false);
  });

  it("ignores a stale departure and never borrows another match's reveal", () => {
    const leave = opening.enter("duel");
    opening.ready("duel", show);
    opening.begin("next", "next board");
    leave();
    const other = vi.fn();
    opening.ready("other", other);
    opening.skip("other");
    expect(other).not.toHaveBeenCalled();
    expect(render).toHaveBeenLastCalledWith("next board");
    opening.ready("next", show);
    vi.runAllTimers();
    opening.presented();
    expect(show.mock.calls).toEqual([[true]]);
  });
});
