import { describe, expect, it } from "vitest";
import {
  createReplaySessionState,
  replaySessionReducer,
} from "../_features/replay/replaySessionState";
import * as replaySessionState from "../_features/replay/replaySessionState";

describe("replay session state", () => {
  it("keeps the replay controls and cursor in place behind Results", () => {
    const start = {
      ...createReplaySessionState({ eventCount: 8, perspectiveId: "1" }),
      eventIndex: 3,
      mobilePanelOpen: true,
      chartOpen: true,
    };
    const open = replaySessionReducer(start, { type: "openResults" });
    expect(open).toMatchObject({
      eventIndex: 3,
      panelOpen: true,
      mobilePanelOpen: true,
      resultsOpen: true,
    });
    const closed = replaySessionReducer(open, { type: "closeResults" });
    expect(closed).toMatchObject({
      eventIndex: 3,
      perspectiveId: "1",
      panelOpen: true,
      mobilePanelOpen: true,
      chartOpen: true,
      resultsOpen: false,
      terminalResultsSeen: false,
    });
    expect(
      replaySessionReducer(closed, { type: "seek", eventIndex: 7 })
    ).toMatchObject({
      eventIndex: 7,
      resultsOpen: true,
      terminalResultsSeen: true,
    });
  });

  it("keeps an intentionally minimized panel minimized after Results", () => {
    const start = {
      ...createReplaySessionState({ eventCount: 4, perspectiveId: null }),
      panelOpen: false,
    };
    const open = replaySessionReducer(start, { type: "openResults" });
    expect(open).toMatchObject({
      panelOpen: false,
      resultsOpen: true,
    });
    expect(replaySessionReducer(open, { type: "closeResults" })).toMatchObject({
      panelOpen: false,
      resultsOpen: false,
    });
  });

  it("keeps the score chart disclosure in replay session state", () => {
    const start = createReplaySessionState({
      eventCount: 4,
      perspectiveId: null,
    });

    const chartOpen = replaySessionReducer(start, {
      type: "setChartOpen",
      open: true,
    });

    expect(chartOpen.chartOpen).toBe(true);
    expect(
      replaySessionReducer(chartOpen, { type: "openResults" }).chartOpen
    ).toBe(true);
  });

  it("lets a scrub inspect the last position without opening Results over the board", () => {
    const start = createReplaySessionState({ eventCount: 8, perspectiveId: "1" });
    const end = replaySessionReducer(start, { type: "scrub", eventIndex: 12 });
    expect(end).toMatchObject({ eventIndex: 7, resultsOpen: false, terminalResultsSeen: false });
    const earlier = replaySessionReducer(end, { type: "scrub", eventIndex: 6 });
    expect(replaySessionReducer(earlier, { type: "seek", eventIndex: 7 }).resultsOpen).toBe(true);
  });

  it("reveals the board after a stats jump from the phone tray and retains perspective and visibility", () => {
    const start = { ...createReplaySessionState({ eventCount: 8, perspectiveId: "1" }),
      mobilePanelOpen: true, revealAllHands: false };
    const jumped = replaySessionReducer(start, { type: "watchMoment", eventIndex: 4 });
    expect(jumped).toMatchObject({ mobilePanelOpen: false, panelOpen: true, perspectiveId: "1",
      revealAllHands: false, resultsOpen: false, eventIndex: 4 });
  });

  it("automatically opens Results once at the terminal event", () => {
    const start = createReplaySessionState({
      eventCount: 3,
      perspectiveId: null,
    });
    const terminal = replaySessionReducer(start, {
      type: "seek",
      eventIndex: 2,
    });
    expect(terminal).toMatchObject({
      panelOpen: true,
      mobilePanelOpen: false,
      resultsOpen: true,
      terminalResultsSeen: true,
    });
    const closed = replaySessionReducer(terminal, { type: "closeResults" });
    expect(
      replaySessionReducer(closed, { type: "seek", eventIndex: 2 }).resultsOpen
    ).toBe(false);
  });
});

describe("postgame replay activation", () => {
  it("does not activate when hydration becomes ready without user intent", () => {
    expect(replaySessionState.createReplayActivationState).toBeTypeOf(
      "function"
    );
    expect(replaySessionState.replayActivationReducer).toBeTypeOf("function");
    if (
      !replaySessionState.createReplayActivationState ||
      !replaySessionState.replayActivationReducer
    ) {
      return;
    }

    const start = replaySessionState.createReplayActivationState({
      identityKey: "A",
    });
    expect(
      replaySessionState.replayActivationReducer(start, {
        type: "payloadReady",
        identityKey: "A",
      })
    ).toEqual(start);
  });

  it("queues one replay activation until a requested payload becomes ready", () => {
    expect(replaySessionState.createReplayActivationState).toBeTypeOf(
      "function"
    );
    expect(replaySessionState.replayActivationReducer).toBeTypeOf("function");
    if (
      !replaySessionState.createReplayActivationState ||
      !replaySessionState.replayActivationReducer
    ) {
      return;
    }

    const start = replaySessionState.createReplayActivationState({
      identityKey: "A",
    });
    const requested = replaySessionState.replayActivationReducer(start, {
      type: "requestReplay",
      payloadStatus: "loading",
      identityKey: "A",
    });
    expect(requested).toEqual({
      identityKey: "A",
      intentPending: true,
      replayActive: false,
    });

    const ready = replaySessionState.replayActivationReducer(requested, {
      type: "payloadReady",
      identityKey: "A",
    });
    expect(ready).toEqual({
      identityKey: "A",
      intentPending: false,
      replayActive: true,
    });
    expect(
      replaySessionState.replayActivationReducer(ready, {
        type: "payloadReady",
        identityKey: "A",
      })
    ).toBe(ready);
  });

  it("drops queued intent when the replay identity changes", () => {
    const start = replaySessionState.createReplayActivationState({
      identityKey: "A",
    });
    const requestedA = replaySessionState.replayActivationReducer(start, {
      type: "requestReplay",
      payloadStatus: "loading",
      identityKey: "A",
    });
    const resetB = replaySessionState.replayActivationReducer(requestedA, {
      type: "resetIdentity",
      identityKey: "B",
    });
    expect(resetB).toEqual({
      identityKey: "B",
      intentPending: false,
      replayActive: false,
    });

    const readyB = replaySessionState.replayActivationReducer(resetB, {
      type: "payloadReady",
      identityKey: "B",
    });
    expect(readyB).toBe(resetB);

    const requestedB = replaySessionState.replayActivationReducer(readyB, {
      type: "requestReplay",
      payloadStatus: "ready",
      identityKey: "B",
    });
    expect(requestedB).toEqual({
      identityKey: "B",
      intentPending: false,
      replayActive: true,
    });
    expect(
      replaySessionState.replayActivationReducer(requestedB, {
        type: "payloadReady",
        identityKey: "B",
      })
    ).toBe(requestedB);
  });

  it("deactivates an already-started replay when identity changes", () => {
    const activeA = replaySessionState.createReplayActivationState({
      identityKey: "A",
      replayActive: true,
    });
    expect(
      replaySessionState.replayActivationReducer(activeA, {
        type: "resetIdentity",
        identityKey: "B",
      })
    ).toEqual({
      identityKey: "B",
      intentPending: false,
      replayActive: false,
    });
  });

  it("atomically preserves a replay click across an identity change", () => {
    const stateA = replaySessionState.createReplayActivationState({
      identityKey: "A",
    });
    const requestedB = replaySessionState.replayActivationReducer(stateA, {
      type: "requestReplay",
      payloadStatus: "loading",
      identityKey: "B",
    });
    expect(requestedB).toEqual({
      identityKey: "B",
      intentPending: true,
      replayActive: false,
    });

    expect(
      replaySessionState.replayActivationReducer(requestedB, {
        type: "payloadReady",
        identityKey: "A",
      })
    ).toBe(requestedB);

    const readyB = replaySessionState.replayActivationReducer(requestedB, {
      type: "payloadReady",
      identityKey: "B",
    });
    expect(readyB).toEqual({
      identityKey: "B",
      intentPending: false,
      replayActive: true,
    });
    expect(
      replaySessionState.replayActivationReducer(readyB, {
        type: "payloadReady",
        identityKey: "B",
      })
    ).toBe(readyB);
  });

  it("queues B while the payload hook still exposes ready state for A", () => {
    expect(replaySessionState.getReplayPayloadStatusForIdentity).toBeTypeOf(
      "function"
    );
    expect(replaySessionState.isReplayReadyForIdentity).toBeTypeOf("function");
    if (
      !replaySessionState.getReplayPayloadStatusForIdentity ||
      !replaySessionState.isReplayReadyForIdentity
    ) {
      return;
    }

    const stateA = replaySessionState.createReplayActivationState({
      identityKey: "A",
    });
    const payloadStatusForB =
      replaySessionState.getReplayPayloadStatusForIdentity({
        identityKey: "B",
        payloadIdentityKey: "A",
        payloadStatus: "ready",
      });
    expect(payloadStatusForB).toBe("loading");

    const requestedB = replaySessionState.replayActivationReducer(stateA, {
      type: "requestReplay",
      payloadStatus: payloadStatusForB,
      identityKey: "B",
    });
    expect(requestedB).toEqual({
      identityKey: "B",
      intentPending: true,
      replayActive: false,
    });
    expect(
      replaySessionState.isReplayReadyForIdentity({
        identityKey: "B",
        activation: requestedB,
        sessionIdentityKey: "B",
        payloadIdentityKey: "A",
      })
    ).toBe(false);

    const staleReadyA = replaySessionState.replayActivationReducer(
      requestedB,
      { type: "payloadReady", identityKey: "A" }
    );
    expect(staleReadyA).toBe(requestedB);

    const readyB = replaySessionState.replayActivationReducer(staleReadyA, {
      type: "payloadReady",
      identityKey: "B",
    });
    expect(readyB).toEqual({
      identityKey: "B",
      intentPending: false,
      replayActive: true,
    });
    expect(
      replaySessionState.isReplayReadyForIdentity({
        identityKey: "B",
        activation: readyB,
        sessionIdentityKey: "B",
        payloadIdentityKey: "B",
      })
    ).toBe(true);
  });
});

describe("postgame result navigation", () => {
  it("opens on the final position when the result is dismissed, without immediately reopening it", () => {
    const state = createReplaySessionState({ eventCount: 9, startAtResult: true });
    expect(state).toMatchObject({ eventIndex: 8, panelOpen: true, resultsOpen: false, terminalResultsSeen: true });
    expect(replaySessionReducer(state, { type: "seek", eventIndex: 8 }).resultsOpen).toBe(false);
  });

  it("opens a linked moment at its exact event with the replay controls available", () => {
    const initial = createReplaySessionState({ eventCount: 9 });
    const revealed = replaySessionReducer(initial, { type: "openResults" });
    const watched = replaySessionReducer(revealed, { type: "watchMoment", eventIndex: 4 });
    expect(watched).toMatchObject({ eventIndex: 4, panelOpen: true, resultsOpen: false });
    expect(replaySessionReducer(revealed, { type: "watchMoment", eventIndex: 8 })).toMatchObject({ eventIndex: 8, resultsOpen: false });
  });
});
