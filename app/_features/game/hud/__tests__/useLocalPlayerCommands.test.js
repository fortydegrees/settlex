import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { createEmptyState } from "@settlehex/game-core";
import { afterEach, describe, expect, it, vi } from "vitest";
import { useLocalPlayerCommands } from "../useLocalPlayerCommands";

function renderCommands(overrides = {}) {
  const events = [];
  const options = {
    G: {},
    player: { id: "0", devCards: [] },
    moves: { buyDevCard: () => events.push(["buy"]) },
    setPlayerAction: (action) => events.push(["action", action]),
    setBuildPickup: (pickup) => events.push(["pickup", pickup]),
    onDevCardPurchaseStart: (snapshot) => events.push(["purchase", snapshot]),
    ...overrides,
  };
  let commands;
  function Probe() {
    commands = useLocalPlayerCommands(options);
    return null;
  }
  renderToStaticMarkup(React.createElement(Probe));
  return { commands, events };
}

afterEach(() => vi.restoreAllMocks());

describe("useLocalPlayerCommands", () => {
  it("ignores read-only build and development card commands before reading game state", () => {
    const G = {};
    const { commands, events } = renderCommands({ readOnly: true, G });
    Object.defineProperty(G, "core", {
      get() { throw new Error("read-only command read state"); },
    });
    commands.startBuildPickup("placeRoad", { left: 1 });
    commands.startDevCardPlay("knight");
    commands.startDevCardPurchaseReveal();
    expect(events).toEqual([]);
  });

  it("records the front face before playing and only sends the card type to the game", () => {
    const rect = { left: 150, top: 200, width: 50, height: 69, right: 200, bottom: 269 };
    const face = { getBoundingClientRect: () => rect };
    const { commands, events } = renderCommands({
      onDevCardPlayStart: (origin) => events.push(["origin", origin]),
      moves: { playDevCardStart: (...args) => {
        events.push(["play", ...args]);
        rect.left = 0;
      } },
    });
    commands.startDevCardPlay("monopoly", { querySelector: () => face });
    expect(events).toEqual([
      ["origin", { playerId: "0", cardType: "monopoly", rect: { ...rect, left: 150 } }],
      ["play", "monopoly"],
    ]);
  });

  it.each([null, "trade", "rollDice", "invalid"])("ignores invalid build action %s", (action) => {
    const { commands, events } = renderCommands();
    commands.startBuildPickup(action, { left: 1 });
    expect(events).toEqual([]);
  });

  it.each([
    ["placeRoad", "road"],
    ["placeSettlement", "settlement"],
    ["placeCity", "city"],
  ])("sets %s before its pickup with a detached rect and launch timing", (action, pieceType) => {
    vi.spyOn(Date, "now").mockReturnValue(1234);
    const rect = { left: 1, top: 2, width: 3, height: 4, right: 4, bottom: 6, x: 1 };
    const { commands, events } = renderCommands();
    commands.startBuildPickup(action, rect, 175);
    rect.left = 999;
    expect(events).toEqual([
      ["action", action],
      ["pickup", {
        pieceType,
        originRect: { left: 1, top: 2, width: 3, height: 4, right: 4, bottom: 6 },
        startedAtMs: 1234,
        launchDelayMs: 175,
      }],
    ]);
    expect(events[1][1].originRect).not.toBe(rect);
  });

  it("starts build pickup without a rect or explicit delay", () => {
    vi.spyOn(Date, "now").mockReturnValue(5678);
    const { commands, events } = renderCommands();
    commands.startBuildPickup("placeRoad");
    expect(events).toEqual([
      ["action", "placeRoad"],
      ["pickup", { pieceType: "road", originRect: null, startedAtMs: 5678, launchDelayMs: 0 }],
    ]);
  });

  it("captures cards, rect and separate public/total VP before exactly one purchase move", () => {
    vi.spyOn(Date, "now").mockReturnValue(9000);
    const core = createEmptyState(["0", "1"]);
    core.buildingsByNodeId = {
      a: { ownerId: "0", type: "settlement" },
      b: { ownerId: "0", type: "city" },
      c: { ownerId: "1", type: "city" },
    };
    core.awards.longestRoadOwnerId = "0";
    core.playerStateById["0"].devCards = ["knight", "victoryPoint"];
    const cards = core.playerStateById["0"].devCards;
    const rect = { left: 10, top: 20, width: 30, height: 40, right: 40, bottom: 60 };
    const { commands, events } = renderCommands({
      G: { core },
      player: { id: "0", devCards: cards },
      moves: { buyDevCard: () => {
        events.push(["buy"]);
        cards.push("victoryPoint");
        rect.top = 999;
        core.buildingsByNodeId.a.type = "city";
      } },
    });
    commands.startDevCardPurchaseReveal({ triggerRect: rect, preLaunchDelayMs: 250 });
    expect(events).toEqual([
      ["purchase", {
        playerId: "0",
        triggerRect: { left: 10, top: 20, width: 30, height: 40, right: 40, bottom: 60 },
        preLaunchDelayMs: 250,
        beforeCards: ["knight", "victoryPoint"],
        vpSnapshot: { publicPoints: 5, totalPoints: 6 },
        startedAtMs: 9000,
      }],
      ["buy"],
    ]);
    expect(events[0][1].beforeCards).not.toBe(cards);
    expect(events[0][1].triggerRect).not.toBe(rect);
  });

  it.each([undefined, null, "hidden"])("defaults missing core, rect, delay and non-array cards (%s)", (devCards) => {
    vi.spyOn(Date, "now").mockReturnValue(42);
    const { commands, events } = renderCommands({ player: { id: "1", devCards } });
    commands.startDevCardPurchaseReveal();
    expect(events).toEqual([
      ["purchase", {
        playerId: "1", triggerRect: null, preLaunchDelayMs: 0, beforeCards: [],
        vpSnapshot: { publicPoints: 0, totalPoints: 0 }, startedAtMs: 42,
      }],
      ["buy"],
    ]);
  });

  it("still buys once when the reveal callback is absent", () => {
    const { commands, events } = renderCommands({ onDevCardPurchaseStart: undefined });
    commands.startDevCardPurchaseReveal({ triggerRect: null });
    expect(events).toEqual([["buy"]]);
  });

  it("respects an in-flight purchase before the disabled dock has rendered", () => {
    const start = vi.fn().mockReturnValueOnce(true).mockReturnValueOnce(false);
    const { commands, events } = renderCommands({
      onDevCardPurchaseStart: start,
      onDevCardPlayStart: () => false,
      moves: {
        buyDevCard: () => events.push(["buy"]),
        playDevCardStart: () => events.push(["play"]),
      },
    });
    commands.startDevCardPurchaseReveal();
    commands.startDevCardPurchaseReveal();
    commands.startDevCardPlay("knight");
    expect(events).toEqual([["buy"]]);
  });

  it("does not buy if preparing the reveal callback throws", () => {
    const { commands, events } = renderCommands({
      onDevCardPurchaseStart: () => { throw new Error("reveal failed"); },
    });
    expect(() => commands.startDevCardPurchaseReveal()).toThrow("reveal failed");
    expect(events).toEqual([]);
  });
});
