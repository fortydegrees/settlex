import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { ResourceDisplayContext } from "../../hud/resourceDisplay";
import { ResourceHand } from "../ResourceHand";
import { getResourceSlots, layoutResourceCards } from "../resourceHandLayout";
import { resourceArtwork } from "../resourceArtwork";

const renderHand = (props, display = "cards") => renderToStaticMarkup(
  <ResourceDisplayContext.Provider value={display}>
    <ResourceHand playerId="0" themeId="emoji" {...props} />
  </ResourceDisplayContext.Provider>
);

describe("resource hand", () => {
  const layout = props => layoutResourceCards(getResourceSlots(props), 376);

  it("packs held types in game order, regardless of the order they were received", () => {
    const positions = counts => layout({ counts }).filter(slot => slot.count)
      .sort((a, b) => a.left - b.left).map(slot => slot.resource);
    expect(positions({ Wheat: 2, Sheep: 1 })).toEqual(["Sheep", "Wheat"]);
    expect(positions({ Ore: 3, Wheat: 1, Brick: 1, Wood: 2, Sheep: 1 })).toEqual([
      "Wood", "Brick", "Sheep", "Wheat", "Ore",
    ]);
    expect(positions({ hidden: 5 })).toEqual([]);
  });

  it("reserves separate landing spots without revealing pending counts", () => {
    const [, brick, sheep, wheat] = layout({ counts: { Sheep: 1 }, incoming: { Brick: 2, Wheat: 1 } });
    expect(brick.count).toBe(0);
    expect(brick.visibleCount).toBe(2);
    expect(sheep).toMatchObject({ left: brick.left + brick.width, count: 1 });
    expect(wheat).toMatchObject({ left: sheep.left + sheep.width, count: 0 });
    expect(wheat.left + wheat.width).toBe(376 - brick.left);
  });

  it("offers one first-card landing target per incoming copy only for an empty hand", () => {
    const incoming = { Sheep: 2 };
    const html = renderHand({ counts: {}, incoming });
    expect(html.match(/data-first-arrival="true"/g)).toHaveLength(2);
    expect(html).not.toContain("<img");
    expect(renderHand({ counts: { Brick: 1 }, incoming })).not.toContain("data-first-arrival");
    expect(renderHand({ counts: {}, incoming }, "icons")).not.toContain("data-first-arrival");
  });

  it.each([false, true])("announces the empty hand once until the first cards land (compact %s)", compact => {
    const empty = { counts: {}, compact };
    for (const props of [empty, { ...empty, incoming: { Sheep: 2 } }, { ...empty, readOnly: true }]) {
      const html = renderHand(props);
      expect(html.match(/aria-label="No resources"/g)).toHaveLength(1);
      expect(html).not.toContain(">No resources<");
      expect(html).not.toContain("<button");
    }
    expect(renderHand({ ...empty, counts: { Sheep: 2 } })).not.toContain("No resources");
    expect(renderHand({ ...empty, action: { kind: "dev-yop" } })).not.toContain("No resources");
    expect(renderHand(empty, "icons")).not.toContain("No resources");
  });

  it("keeps read-only and masked hands out of the quick-trade and empty states", () => {
    const hidden = renderHand({ counts: {}, hasUnknown: true, readOnly: true });
    expect(hidden).not.toContain("No resources");
    expect(hidden).not.toContain("<img");
    const shown = renderHand({ counts: { Ore: 4 }, canQuickTrade: () => true, onResourceClick() {}, readOnly: true });
    expect(shown).not.toContain("<button");
    expect(shown).toContain("4 Ore");
  });

  it("removes the last given type, holds received cards in flight and restores the correct slot on landing", () => {
    const trade = {
      selecting: true, canGive: () => false, rates: {}, deltas: {},
      trade: { give: Array(4).fill("Wood"), receive: ["Brick"] },
    };
    const held = { Wood: 4, Sheep: 1 };
    const slots = layout({ counts: held, trade });
    expect(slots[0].count).toBe(0);
    expect(slots[2].count).toBe(1);
    expect(slots[2].left + slots[2].width / 2).toBe(188);
    expect(layout({ counts: held, trade, incoming: { Wood: 1 } })[2].left).toBe(slots[2].left);
    const restored = layout({ counts: held });
    expect(restored[2].left).toBe(restored[0].left + restored[0].width);
    const counts = { Sheep: 1, Brick: 1 };
    const flight = layout({ counts, trade: { ...trade, selecting: false, completed: { receive: { Brick: 1 } } } });
    expect(flight[1].count).toBe(0);
    expect(flight[2]).toMatchObject({ count: 1, left: flight[1].left + flight[1].width });
    expect(layout({ counts })[1]).toMatchObject({ count: 1, left: flight[1].left });
  });

  it("shows four separate Sheep and a Wheat, with only one quick-trade control", () => {
    const counts = { Wheat: 1, Sheep: 4 };
    const html = renderHand({ counts, canQuickTrade: kind => kind === "Sheep", onResourceClick() {} });
    expect(html.match(/<img\b/g)).toHaveLength(5);
    expect(html.match(/<button\b/g)).toHaveLength(1);
    expect(html).not.toContain("resource-stack-badge");
    const slots = getResourceSlots({ counts });
    const [, , sheep, wheat] = layoutResourceCards(slots, 376);
    expect(sheep.step).toBeGreaterThan(sheep.cardWidth);
    expect(sheep.left).toBe(376 - wheat.left - wheat.width);
    const gap = sheep.width - sheep.faceWidth;
    expect(gap).toBeGreaterThan(sheep.step - sheep.cardWidth);
    expect(gap).toBeLessThan(12);
    expect(sheep.faceWidth).toBe(sheep.cardWidth + 3 * sheep.step);
    expect(wheat.cardWidth).toBe(sheep.cardWidth);
  });

  it("keeps the five counted faces near development-card size in a phone hand", () => {
    const slots = getResourceSlots({ counts: { Wood: 6, Brick: 3, Sheep: 3, Wheat: 4, Ore: 5 } });
    const hand = layoutResourceCards(slots, 171, true);
    for (const group of hand) {
      expect(group.cardWidth).toBeGreaterThanOrEqual(30);
      expect(group.showBadge).toBe(true);
      expect(group.left + group.width).toBeLessThanOrEqual(171.001);
    }
  });

  it("omits the badge on four readable Sheep even on a 320px phone", () => {
    const slots = getResourceSlots({ counts: { Sheep: 4, Wheat: 1 } });
    const [, , sheep] = layoutResourceCards(slots, 147, true);
    expect(sheep.step).toBeLessThan(sheep.cardWidth);
    expect(sheep.visibleCount).toBe(4);
    expect(sheep.showBadge).toBe(false);
  });

  it("counts tightly stacked cards but leaves a slight overlap unlabelled", () => {
    const slots = getResourceSlots({ counts: { Wood: 3, Brick: 1, Sheep: 2, Wheat: 2, Ore: 2 } });
    expect(layoutResourceCards(slots, 376, false, 46).some(slot => slot.showBadge)).toBe(false);
    expect(layoutResourceCards(slots, 222, true)[0].showBadge).toBe(true);
  });

  it.each([106, 148, 217, 275, 376])("keeps every group in bounds and overlaps only duplicates at %i px", width => {
    const counts = { Wood: 3, Brick: 1, Sheep: 4, Wheat: 2, Ore: 2 };
    const slots = getResourceSlots({ counts });
    const groups = layoutResourceCards(slots, width, width < 230);
    let right = groups[0].left;
    for (const group of groups) {
      expect(group.left).toBeCloseTo(right);
      expect(group.cardWidth).toBeGreaterThan(0);
      if (group.count > 1) expect(group.step).toBeGreaterThan(0);
      expect(group.width).toBeGreaterThan(group.cardWidth + group.step * (group.visibleCount - 1));
      right += group.width;
    }
    expect(right).toBeCloseTo(width - groups[0].left);
    expect(groups[0].left).toBeGreaterThanOrEqual(-0.001);
  });

  it.each([36, 46])("reserves the final width for every incoming copy at %i px without revealing it early", cardWidth => {
    const counts = { Sheep: 2, Wheat: 1 };
    const incoming = { Brick: 1, Sheep: 2 };
    const pending = layoutResourceCards(getResourceSlots({ counts, incoming }), 376, false, cardWidth);
    const landed = layoutResourceCards(getResourceSlots({ counts: { Brick: 1, Sheep: 4, Wheat: 1 } }), 376, false, cardWidth);
    expect(pending[2].cardWidth).toBe(cardWidth);
    expect(pending[2].step).toBeGreaterThan(cardWidth);
    expect(pending.map(s => [s.left, s.width])).toEqual(landed.map(s => [s.left, s.width]));
    expect(renderHand({ counts, incoming, cardWidth }).match(/<img\b/g)).toHaveLength(3);
  });

  it.each([224, 275])("keeps a phone discard target for every held type at %i px", width => {
    const counts = { Wood: 3, Brick: 1, Sheep: 2, Wheat: 2, Ore: 2 };
    const action = { kind: "discard", selecting: true, remaining: r => counts[r], canPick: () => true };
    const slots = layoutResourceCards(getResourceSlots({ counts, action }), width, true);
    for (const slot of slots) expect(slot.width).toBeGreaterThanOrEqual(44);
    expect(slots.at(-1).left + slots.at(-1).width).toBeLessThanOrEqual(width + 0.001);
  });

  it.each([false, true])("shows singles, overlapping duplicates and the full stack count (compact %s)", compact => {
    const html = renderHand({ compact, counts: { Ore: 12, Wood: 1 } });
    expect(html).toContain("resource-stack-badge");
    expect(html).toContain("1 Wood");
    expect(html).toContain("12 Ore");
    expect(html).not.toContain("card_sheep.svg");
    expect(html).not.toContain("<button");
    expect(html).toContain('draggable="false"');
    expect(renderHand({ compact, counts: {} })).not.toContain("<img");
    expect(renderHand({ compact, counts: {} }, "icons").match(/draggable="false"/g)).toHaveLength(5);
  });

  it("uses the same trade and discard availability for either display", () => {
    for (const display of ["icons", "cards"]) {
      const props = { counts: { Sheep: 4, Ore: 1 }, canQuickTrade: kind => kind === "Sheep", onResourceClick() {} };
      const hand = renderHand(props, display);
      expect(hand).toContain("Trade Sheep");
      expect(hand).not.toContain("Trade Ore");
      const discard = { kind: "discard", selecting: true, remaining: kind => kind === "Ore" ? 1 : 0, canPick: () => false };
      const draft = renderHand({ ...props, action: discard }, display);
      expect(draft).toContain("Discard ore, 1 available");
      expect(draft).toContain("disabled");
      expect(draft).not.toContain("card_sheep.svg");
      expect(draft).not.toContain("Trade Sheep");
    }
  });
});

describe("resource artwork", () => {
  it("resolves theme icons and resource cards for the same visible value", () => {
    expect(resourceArtwork("Ore", "palette-b", "icons").src).toBe("/svgs/palette-themes/option-b/icon_ore.svg");
    expect(resourceArtwork("Ore", "palette-b", "cards").src).toBe("/svgs/cards/resource/card_ore.svg");
  });
  it.each([undefined, "hidden", "Unknown", "constructor"])("uses only a back for %s", resource => {
    for (const display of ["cards", "icons"]) {
      expect(resourceArtwork(resource, "emoji", display).src).toBe("/svgs/cards/resource/card_rescardback.svg");
    }
  });
});
