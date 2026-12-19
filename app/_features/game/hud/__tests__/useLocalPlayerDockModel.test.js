import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { buildTopology, createEmptyState, ResourceType } from "@settlehex/game-core";
import { describe, expect, it, vi } from "vitest";
import { applyReadOnlyDockState, useLocalPlayerDockModel } from "../useLocalPlayerDockModel";

function renderTradeModel(overrides = {}) {
  const core = createEmptyState(["0", "1"]);
  core.phase = "normal";
  core.playerStateById["0"].resources = Array(4).fill(ResourceType.WOOD);
  let model;
  function Probe() {
    model = useLocalPlayerDockModel({
      G: { core, coreTopology: buildTopology([]) },
      ctx: { currentPlayer: "0", activePlayers: { "0": "postRoll" } },
      player: { ...core.playerStateById["0"], id: "0" },
      clientPlayerID: "0",
      themeId: "classic",
      ...overrides,
    });
    return null;
  }
  renderToStaticMarkup(React.createElement(Probe));
  return model;
}

describe("useLocalPlayerDockModel helpers", () => {
  it("prevents a second purchase through landing without taking away End Turn or Trade", () => {
    const player = { id: "0", resources: ["Sheep", "Wheat", "Ore", ...Array(4).fill("Wood")] };
    const options = { player, canEnd: true };
    const enabled = model => model.dynamicActions.filter(action => action?.enabled).map(action => action.name);
    const normal = renderTradeModel(options);
    expect(enabled(normal)).toContain("devCard");
    const busy = renderTradeModel({ ...options, purchaseBusy: true });
    expect(enabled(busy)).not.toContain("devCard");
    expect(enabled(busy)).toContain("trade");
    expect(busy.endTurnEnabled).toBe(true);
  });

  it("warns above the discard limit only once incoming resources reach the hand", () => {
    const core = createEmptyState(["0", "1"]);
    core.phase = "normal";
    core.ruleset = { ...core.ruleset, discardLimit: 7 };
    core.playerStateById["0"].resources = Array(8).fill(ResourceType.WOOD);
    const hand = {
      G: { core, coreTopology: buildTopology([]) },
      player: { ...core.playerStateById["0"], id: "0" },
    };
    expect(renderTradeModel({ ...hand, pendingPayout: { total: 1, resources: { Wood: 1 } } }).isOverLimit).toBe(false);
    expect(renderTradeModel(hand).isOverLimit).toBe(true);
  });

  it("disables Road Building when the player has no legal edge", () => {
    const core = createEmptyState(["0", "1"]);
    core.phase = "normal";
    core.playerStateById["0"].devCards = ["roadBuilding"];
    const model = renderTradeModel({
      G: { core, coreTopology: buildTopology([]) },
      player: { ...core.playerStateById["0"], id: "0" },
    });
    expect(model.devPlayableCountsByType.roadBuilding).toBe(0);
  });
  it("opens ordinary trade without treating dock animation data as a resource preset", () => {
    const onTradeClick = vi.fn();
    const model = renderTradeModel({ onTradeClick });
    const action = model.dynamicActions.find((entry) => entry?.name === "trade");
    expect(action.enabled).toBe(true);
    action.action({ triggerRect: { x: 10, y: 20, width: 48, height: 48 }, preLaunchDelayMs: 0 });
    expect(onTradeClick.mock.calls).toEqual([[]]);
  });

  it("keeps the resource preset for an eligible quick trade", () => {
    const onTradeClick = vi.fn();
    const model = renderTradeModel({ onTradeClick });
    model.handleResourceClick(ResourceType.WOOD);
    model.handleResourceClick(ResourceType.ORE);
    expect(onTradeClick.mock.calls).toEqual([[ResourceType.WOOD]]);
  });

  it("does not quick-trade from a read-only view", () => {
    const onTradeClick = vi.fn();
    const model = renderTradeModel({ onTradeClick, readOnly: true });
    model.handleResourceClick(ResourceType.WOOD);
    expect(model.canQuickTradeResource(ResourceType.WOOD)).toBe(false);
    expect(onTradeClick).not.toHaveBeenCalled();
  });

  it("marks only the picked-up build piece as selected", () => {
    const selectedNames = (model) =>
      model.dynamicActions
        .filter((action) => action?.selected)
        .map((action) => action.name);

    expect(selectedNames(renderTradeModel())).toEqual([]);
    expect(
      selectedNames(renderTradeModel({ buildPickup: { pieceType: "road" } }))
    ).toEqual(["road"]);
  });

  it("forces every dock capability off in replay", () => {
    expect(
      applyReadOnlyDockState({
        readOnly: true,
        dynamicActions: [{ name: "road", enabled: true }],
        rollEnabled: true,
        endTurnEnabled: true,
      })
    ).toEqual({
      dynamicActions: [{ name: "road", enabled: false }],
      rollEnabled: false,
      endTurnEnabled: false,
    });
  });

  it("keeps only piece counts in the read-only dock", () => {
    const model = renderTradeModel({ readOnly: true });
    expect(model.dynamicActions.map((action) => action.name)).toEqual([
      "road", "settlement", "city",
    ]);
    expect(model.dynamicActions.every((action) => !action.enabled)).toBe(true);
  });

  it("preserves live dock actions and their eligibility", () => {
    const dynamicActions = [
      { name: "trade", enabled: true },
      { name: "devCard", enabled: false },
      null,
    ];
    const model = applyReadOnlyDockState({
      readOnly: false, dynamicActions, rollEnabled: true, endTurnEnabled: false,
    });
    expect(model.dynamicActions).toBe(dynamicActions);
    expect(model.rollEnabled).toBe(true);
    expect(model.endTurnEnabled).toBe(false);
  });
});
