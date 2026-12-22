import { describe, expect, it } from "vitest";
import { getBoardLayout } from "../../board/boardLayout";
import { getPortRenderModel } from "../../board/portLayout";
import { desktopDuelInset, desktopFeedLayout, desktopFeedWidth, desktopFeedWidths, resizeDesktopFeed, toggleDesktopFeed } from "../desktopFeedLayout";
import { normalizeLeftMetaRailDesktopPrefs } from "../leftMetaRailPreferences";

const both = normalizeLeftMetaRailDesktopPrefs(null);
const size = (prefs) => desktopFeedLayout(prefs, 700);
const toggle = (prefs, id) => toggleDesktopFeed(prefs, size(prefs), id);
const resize = (prefs, edge, value) => {
  const layout = size(prefs);
  return { ...prefs, panelHeights: resizeDesktopFeed(prefs.panelHeights, layout, layout[edge], value) };
};

describe("desktop game feed", () => {
  it("gives floating panels reading room without letting a resize cross the middle", () => {
    const viewport = { width: 820, height: 1180 };
    const widths = desktopFeedWidths({ ...viewport, overlay: true });
    expect(widths.automatic).toBeGreaterThan(desktopFeedWidths(viewport).automatic);
    expect(widths.automatic).toBeGreaterThan(widths.min);
    expect(widths.max).toBeGreaterThan(widths.automatic);
    expect(desktopFeedWidth({ customWidth: true, panelWidth: 448 }, widths) + 16)
      .toBeLessThan(viewport.width / 2);
  });

  it("uses extra reading room on large tables without overriding saved sizes", () => {
    const viewport = { width: 1920, height: 1080 };
    const widths = desktopFeedWidths(viewport, [], 16, 2);
    expect(widths.automatic).toBeGreaterThan(desktopFeedWidths(viewport).automatic);
    expect(desktopFeedWidth({ ...both, customWidth: true, panelWidth: 330 }, widths)).toBe(330);
    const layout = desktopFeedLayout(both, 840, 16, 840, 2);
    expect(layout.log).toBeGreaterThan(desktopFeedLayout(both, 840).log);
    expect(desktopFeedLayout({ ...both, panelHeights: { log: .4 } }, 840, 16, 840, 2).log)
      .toBe(Math.round(layout.room * .4));
  });

  it("keeps a widened log beside the opponent when the panels start higher", () => {
    const viewport = { width: 1024, height: 576 };
    const sizes = desktopFeedWidths({ ...viewport, feedTop: 80 });
    expect(sizes.max + 16).toBeLessThanOrEqual(viewport.width / 2 - 200 - 16);
    expect(desktopFeedWidths({ ...viewport, feedTop: 152 }).max).toBeGreaterThan(sizes.max);
  });

  it("clears the minimum rail on a tall duel without shifting widescreen boards", () => {
    const port = { type: "Port", coordinate: [-3, 3, 0], tile: { direction: "WEST" } };
    for (const viewport of [{ width: 1024, height: 940 }, { width: 1200, height: 1300 }]) {
      const leftInset = desktopDuelInset(viewport, [port]);
      const { size, center } = getBoardLayout({ ...viewport, leftInset });
      const { marker } = getPortRenderModel({
        coordinate: port.coordinate, size, boardCenter: center, direction: port.tile.direction,
      });
      expect(marker.left).toBeGreaterThanOrEqual(desktopFeedWidths(viewport, [port]).min + 32);
      expect(viewport.width - center[0]).toBeGreaterThan(5.5 * size);
    }
    expect(desktopDuelInset({ width: 1440, height: 900 }, [port])).toBe(0);
    expect(desktopDuelInset({ width: 3840, height: 2160 }, [port])).toBe(0);
  });

  it("keeps the responsive default until the user chooses a width", () => {
    const laptop = desktopFeedWidths({ width: 1440, height: 900 });
    const desktop = desktopFeedWidths({ width: 1920, height: 1080 });
    const oldSave = normalizeLeftMetaRailDesktopPrefs({ panelWidth: 350 });
    expect(desktopFeedWidth(oldSave, laptop)).toBe(323);
    expect(desktopFeedWidth(oldSave, desktop)).toBe(352);
    const custom = normalizeLeftMetaRailDesktopPrefs({ panelWidth: 350, customWidth: true });
    expect(desktopFeedWidth(custom, laptop)).toBe(350);
    expect(desktopFeedWidth(custom, desktop)).toBe(350);
  });

  it("uses a 300px reading width unless the board leaves less room", () => {
    const desktop = desktopFeedWidths({ width: 1440, height: 900 });
    const narrowSave = normalizeLeftMetaRailDesktopPrefs({ panelWidth: 265, customWidth: true });
    expect(desktop.min).toBe(300);
    expect(desktopFeedWidth(narrowSave, desktop)).toBe(300);
    expect(desktopFeedWidths({ width: 1280, height: 800 }).automatic).toBe(300);
    const compact = desktopFeedWidths({ width: 1080, height: 768 });
    expect(compact.max).toBeLessThan(300);
    expect(compact.min).toBe(compact.max);
    expect(desktopFeedWidth(narrowSave, compact)).toBe(compact.max);
  });

  it("keeps clear of the outer port and recovers the saved width on a larger screen", () => {
    const saved = { ...both, panelWidth: 432, customWidth: true };
    const viewport = { width: 1440, height: 900 };
    const port = { type: "Port", coordinate: [-3, 3, 0], tile: { direction: "WEST" } };
    const coast = desktopFeedWidths(viewport);
    const harbour = desktopFeedWidths(viewport, [port]);
    expect(harbour.max).toBeLessThan(coast.max);
    expect(desktopFeedWidth(saved, harbour)).toBe(harbour.max);
    const shortSide = desktopFeedWidths({ width: 1024, height: 768 });
    expect(desktopFeedWidth(saved, shortSide)).toBe(shortSide.min);
    const restored = toggle(toggle(saved, "chat"), "chat");
    expect(desktopFeedWidth(restored, desktopFeedWidths({ width: 1920, height: 1080 }))).toBe(432);
  });

  it("takes space from chat first and changes just the lower panel at its bottom", () => {
    const before = size(both);
    const divided = resize(both, "split", before.log + 32);
    expect(size(divided)).toMatchObject({ log: before.log + 32, chat: before.chat - 32 });
    const taller = resize(divided, "lower", before.chat + 64);
    expect(size(taller)).toMatchObject({ log: before.log + 32, chat: before.chat + 64 });
    expect(size(normalizeLeftMetaRailDesktopPrefs(taller))).toEqual(size(taller));
    expect(size(resize(taller, "split", null))).toEqual(before);
  });

  it("pushes minimum-height chat down in the same drag or a new drag", () => {
    const { log, chat, lower } = size(both);
    const threshold = log + chat - lower.min;
    const atMinimum = resize(both, "split", threshold);
    for (const start of [both, atMinimum]) {
      const pushed = resize(start, "split", threshold + 48);
      expect(size(pushed)).toMatchObject({
        log: threshold + 48, chat: lower.min, lower: { top: lower.top + 48 },
      });
    }
  });

  it("stops the divider before chat would overlap the hand", () => {
    const layout = desktopFeedLayout(both, 700, 16, 620);
    const panelHeights = resizeDesktopFeed(both.panelHeights, layout, layout.split, 2000);
    const pushed = desktopFeedLayout({ ...both, panelHeights }, 700, 16, 620);
    expect(pushed.chat).toBe(layout.lower.min);
    expect(pushed.lower.top).toBe(620);
  });

  it("does not scale the split on a sideways drag and only clips what reaches the hand", () => {
    const saved = resize(both, "split", 290);
    const { log, chat } = size(saved);
    expect(desktopFeedLayout(saved, 700, 16, 620)).toMatchObject({ log, chat });
    const tall = resize(saved, "lower", 350);
    expect(desktopFeedLayout(tall, 700, 16, 620)).toMatchObject({ log, chat: 620 - 16 - log });
    expect(size(tall).chat).toBe(350);
  });

  it("keeps even a squeezed chat at the same height when a very tall log folds away", () => {
    const large = resize(toggle(both, "chat"), "lower", 2000);
    const restored = toggle(large, "chat");
    expect(size(restored).chat).toBeLessThan(size(both).chat);
    const solo = toggle(restored, "log");
    expect(size(solo).chat).toBe(size(restored).chat);
    expect(size(solo).lower.top).toBeLessThan(size(restored).lower.top);
    expect(size(resize(solo, "lower", 350)).chat).toBe(350);
    expect(size(toggle(restored, "chat")).log).toBe(size(large).log);
  });

  it("retains the split across both toggle orders, with no resize handles when fully closed", () => {
    const split = resize(both, "split", 268);
    for (const [a, b] of [["log", "chat"], ["chat", "log"]]) {
      const single = toggle(split, a);
      expect(size(single).split).toBeNull();
      expect(size(single).lower.id).toBe(b);
      const collapsed = toggle(single, b);
      expect(size(collapsed)).toMatchObject({ split: null, lower: null });
      expect(size(toggle(toggle(collapsed, a), b))).toEqual(size(split));
    }
  });

  it("fits both panels to shorter windows and rejects invalid saved heights", () => {
    const prefs = normalizeLeftMetaRailDesktopPrefs({ panelHeights: { log: 0.6, chat: -1, other: 0.2 } });
    expect(prefs.panelHeights).toEqual({ log: 0.6 });
    const short = desktopFeedLayout(prefs, 280);
    expect(short.lower.top).toBeLessThanOrEqual(280);
    expect(short.chat).toBeGreaterThanOrEqual(short.lower.min);
    expect(size(prefs).log).toBe(Math.round(size(prefs).room * 0.6));
  });
});
