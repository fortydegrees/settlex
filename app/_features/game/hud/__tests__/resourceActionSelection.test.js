import { describe, expect, it } from "vitest";
import { createEmptyState } from "@settlehex/game-core";
import {
  getResourceActionCapacity,
  getDiscardedCards,
  getResourceActionState,
  getResourceActionPayload,
  getResourceActionShortcut,
  getTradeShortcut,
  reconcileResourceSelection,
  selectResource,
} from "../resourceActionSelection";

describe("resource action selection", () => {
  it("keeps discard order while limiting the selection to the hand and required count", () => {
    const capacity = { Wood: 2, Brick: 1 };
    const chosen = reconcileResourceSelection(["Wood", "Brick", "Wood", "Wood", "Sheep"], capacity, 3);
    expect(chosen).toEqual(["Wood", "Brick", "Wood"]);
    expect(selectResource({ kind: "discard", chosen, capacity, count: 3, resource: "Brick" })).toBe(chosen);
    expect(getResourceActionPayload("discard", chosen, 3, capacity)).toEqual(chosen);
    expect(getResourceActionPayload("discard", chosen, 3, { Wood: 1, Brick: 1 })).toBeUndefined();
  });

  it("uses the real finite bank for Year of Plenty and allows duplicates when stock permits", () => {
    const core = createEmptyState(["0", "1"]);
    core.ruleset = { ...core.ruleset, bank: { ...core.ruleset.bank, finite: true } };
    core.bank.resources = ["Wood", "Wood", "Sheep"];
    const capacity = getResourceActionCapacity({ kind: "dev-yop", core });
    expect(selectResource({ kind: "dev-yop", chosen: ["Wood"], capacity, count: 2, resource: "Wood" })).toEqual(["Wood", "Wood"]);
    expect(selectResource({ kind: "dev-yop", chosen: ["Sheep"], capacity, count: 2, resource: "Sheep" })).toEqual(["Sheep"]);
    expect(getResourceActionPayload("dev-yop", [], 0, capacity)).toEqual([]);
    expect(getResourceActionCapacity({ kind: "dev-yop", core: { ...core, ruleset: { bank: { finite: false } } } }).Ore).toBe(Infinity);
  });

  it("lets a Monopoly selection change or clear without consulting the bank", () => {
    const capacity = getResourceActionCapacity({ kind: "dev-monopoly" });
    const initial = selectResource({ kind: "dev-monopoly", chosen: [], count: 1, capacity, resource: "Ore" });
    expect(getResourceActionPayload("dev-monopoly", initial, 1, capacity)).toBe("Ore");
    expect(selectResource({ kind: "dev-monopoly", chosen: initial, count: 1, capacity, resource: "Ore" })).toEqual([]);
    expect(selectResource({ kind: "dev-monopoly", chosen: initial, count: 1, capacity, resource: "Sheep" })).toEqual(["Sheep"]);
  });

  it("restores only the viewer's authoritative discard for the current turn", () => {
    const log = [
      { id: 1, type: "discard", turn: 12, actorId: "0", data: { resources: { Brick: 4 } } },
      { id: 2, type: "discard", turn: 13, actorId: "0", data: { resources: { Wood: 3, Ore: 1 } }, forced: true },
      { id: 3, type: "discard", turn: 13, actorId: "1", data: { resources: { Wheat: 4 } } },
    ];
    expect(getDiscardedCards(log, "0", 13)).toEqual({ cards: ["Wood", "Wood", "Wood", "Ore"], id: 2, forced: true });
    expect(getDiscardedCards(log, "2", 13)).toBeNull();
    expect(getDiscardedCards(log, "0", 14)).toBeNull();
  });

  it("passes on an automatic discard when the robber skips directly to post-roll", () => {
    const log = [
      { id: 101, type: "forced:discardSelection", turn: 18, actorId: "system", data: { playerId: "0" } },
      { id: 102, type: "discard", turn: 18, actorId: "0", data: { resources: { Wood: 3, Ore: 1 } }, forced: true },
      { id: 103, type: "robber:skip", turn: 18, actorId: "0" },
    ];
    const postRoll = {
      log, playerId: "0", turn: 18, needsToDiscard: false,
    };
    expect(getResourceActionState(postRoll)).toEqual({
      kind: "discard", completed: { id: 102, cards: ["Wood", "Wood", "Wood", "Ore"], forced: true },
    });
    expect(getResourceActionState({ ...postRoll, devPlayMode: "dev-yop" })).toEqual({
      kind: "dev-yop", completed: null,
    });
    expect(getResourceActionState({ ...postRoll, turn: 19 })).toEqual({
      kind: null, completed: null,
    });
  });

  it("maps discard shortcuts in hand order and leaves text fields, modified keys and repeats alone", () => {
    expect(["1", "2", "3", "4", "5"].map((key) => getResourceActionShortcut({ key }))).toEqual(["Wood", "Brick", "Sheep", "Wheat", "Ore"]);
    expect(getResourceActionShortcut({ key: "Backspace" })).toBe("return");
    expect(getResourceActionShortcut({ key: "Enter" })).toBe("confirm");
    expect(getResourceActionShortcut({ key: "Enter", target: { closest: () => true } })).toBeNull();
    expect(getResourceActionShortcut({ key: "1", ctrlKey: true })).toBeNull();
    expect(getResourceActionShortcut({ key: "1", repeat: true })).toBeNull();
  });

  it("maps trade shortcuts: numbers give, Backspace returns, Enter confirms, Escape closes", () => {
    expect(getTradeShortcut({ key: "1" })).toBe("Wood");
    expect(getTradeShortcut({ key: "Backspace" })).toBe("return");
    expect(getTradeShortcut({ key: "Enter" })).toBe("confirm");
    expect(getTradeShortcut({ key: "Escape" })).toBe("close");
    expect(getTradeShortcut({ key: "Escape", repeat: true })).toBeNull();
    expect(getTradeShortcut({ key: "Escape", target: { closest: () => true } })).toBeNull();
  });

  it("confirms a ready trade with Enter from a focused card, but not from the close button or a text field", () => {
    // A stand-in target that sits inside whichever element `selector` names.
    const inside = (selector) => ({ closest: (query) => (query.split(",").map((part) => part.trim()).includes(selector) ? {} : null) });
    const ready = { canConfirm: true };
    expect(getTradeShortcut({ key: "Enter", target: inside("button") }, ready)).toBe("confirm");
    expect(getTradeShortcut({ key: "Enter", target: inside("[data-trade-close]") }, ready)).toBeNull();
    expect(getTradeShortcut({ key: "Enter", target: inside("[data-resource-pick-count]") }, ready)).toBeNull();
    expect(getTradeShortcut({ key: "Enter", target: inside("[data-player-chat]") }, ready)).toBeNull();
    for (const field of ["input", "textarea", "select", "[contenteditable]"]) {
      expect(getTradeShortcut({ key: "Enter", target: inside(field) }, ready)).toBeNull();
    }
    expect(getTradeShortcut({ key: "Enter", repeat: true }, ready)).toBeNull();
    expect(getTradeShortcut({ key: "Enter", shiftKey: true }, ready)).toBeNull();
    // Not ready: a focused button keeps its own Enter, as discard and the dev pickers do.
    expect(getTradeShortcut({ key: "Enter", target: inside("button") }, { canConfirm: false })).toBeNull();
    expect(getTradeShortcut({ key: "Enter", target: inside("button") })).toBeNull();
    expect(getResourceActionShortcut({ key: "Enter", target: inside("button") })).toBeNull();
  });
});
