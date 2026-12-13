import { describe, expect, it } from "vitest";
import { applyLobbySettingsPatch, resolveLobbyPreset } from "../../../../../lib/shared/lobbySettings.js";
import { presentLobby } from "../../../../../lib/shared/lobbyState.js";
import { describeLobbyFailure } from "../lobbyRequests.js";
import {
  describeLobbyHeadline,
  describeLobbyPreset,
  describePresetSwitch,
  describeLobbySettings,
  isFreshLobbyStart,
  resolveLobbyView,
} from "../lobbyPresentation.js";

const now = new Date("2026-12-03T12:00:00Z");
const host = { accountId: "h", name: "Ada", joinedAt: now, seenAt: now, color: "red", ready: false };
const guest = { accountId: "g", name: "Grace", joinedAt: now, seenAt: now, color: "royal", ready: false };
const view = ({ viewer, seats = [host, guest], ...record } = {}) =>
  presentLobby({
    id: "lobby-1", visibility: "private", status: "open", hostAccountId: "h", seatCount: 2,
    settings: resolveLobbyPreset("duel"), seats, ...record,
  }, { viewerAccountId: viewer, now });

describe("lobby room presentation", () => {
  it("opens a fresh game for both seats only when their own room starts", () => {
    for (const viewer of ["h", "g"]) {
      const seated = view({ viewer });
      const started = view({ viewer, status: "started", gameMatchID: "m1" });
      expect(isFreshLobbyStart(seated, started)).toBe(true);
      expect(isFreshLobbyStart(seated, { ...seated, starting: true })).toBe(false);
      expect(isFreshLobbyStart(null, started)).toBe(false);
      expect(isFreshLobbyStart(started, started)).toBe(false);
      expect(isFreshLobbyStart(view({ viewer, id: "other" }), started)).toBe(false);
      expect(isFreshLobbyStart(view(), started)).toBe(false);
      expect(isFreshLobbyStart(seated, view({ status: "started", gameMatchID: "m1" }))).toBe(false);
    }
  });

  it("gives the host, a seated guest and a visitor their own room", () => {
    expect(resolveLobbyView(view({ viewer: "h" }))).toBe("host");
    expect(resolveLobbyView(view({ viewer: "g" }))).toBe("guest");
    expect(resolveLobbyView(view({ viewer: null, seats: [host] }))).toBe("visitor");
  });

  it("sends players into a started game and everyone else to watch it", () => {
    expect(resolveLobbyView(view({ viewer: "g", status: "started", gameMatchID: "m1" }))).toBe("playing");
    expect(resolveLobbyView(view({ viewer: null, status: "started", gameMatchID: "m1" }))).toBe("spectating");
  });

  it("names the room after its current host across roles, capacity and readiness", () => {
    for (const viewer of ["h", "g", null]) {
      for (const seats of [[host], [host, guest], [host, { ...guest, ready: true }]]) {
        expect(describeLobbyHeadline(view({ viewer, seats })).title).toBe("Ada’s lobby");
      }
    }
    expect(describeLobbyHeadline({ status: "open", seats: [{ isHost: true, isYou: true }] }).title).toBe("Your lobby");
    expect(describeLobbyHeadline(view({ hostAccountId: "g", seats: [guest] })).title).toBe("Grace’s lobby");
  });

  it("shortens old rule activity and preserves a player quoting the same line", () => {
    const text = "Ada changed turn timer to Fast. Waiting for Grace to ready up again.";
    const room = view({ viewer: "h", messages: [
      { id: "edit", kind: "activity", text }, { id: "chat", name: "Grace", authorId: "g", text },
    ] });
    expect(room.messages[0]).toMatchObject({ text: "Ada changed turn timer to Fast.", event: "timer" });
    expect(room.messages[0].parts).toEqual([{ name: "Ada", color: "red" }, " changed turn timer to Fast."]);
    expect(room.messages[1]).toMatchObject({ text, name: "Grace" });
    expect(room.messages[1]).not.toHaveProperty("parts");
  });

  it("follows a legacy colour change after the guest has left", () => {
    const room = view({ seats: [host], messages: [
      { id: "hello", name: "Grace", color: "red", text: "Hi" },
      { id: "before", kind: "activity", event: "ready", text: "Grace is ready." },
      { id: "change", kind: "activity", event: "colour", text: "Grace changed colour to sky." },
      { id: "after", kind: "activity", event: "kick", text: "Ada kicked Grace." },
    ] });
    expect(room.messages[1].parts[0]).toEqual({ name: "Grace", color: "red" });
    expect(room.messages[2].parts[0]).toEqual({ name: "Grace", color: "sky" });
    expect(room.messages[3].parts).toEqual([
      { name: "Ada", color: "red" }, " kicked ", { name: "Grace", color: "sky" }, ".",
    ]);
  });

  it("says why a lobby closed", () => {
    expect(describeLobbyHeadline(view({ viewer: "g", status: "closed", closedReason: "host-closed" }))).toEqual({
      title: "This lobby has closed",
      hint: "The host closed it",
    });
  });

  it("keeps the room title while the match is being made", () => {
    const starting = { seats: [host, { ...guest, ready: true }], startingAt: now };
    for (const viewer of ["h", "g"]) {
      const lobby = view({ viewer, ...starting });
      expect(lobby).toMatchObject({ starting: true, canStart: false });
      expect(describeLobbyHeadline(lobby).title).toBe("Ada’s lobby");
    }
  });

  it("names a custom lobby after the preset it came from and marks what changed", () => {
    const settings = applyLobbySettingsPatch(resolveLobbyPreset("duel"), { victoryPoints: 12 });
    const lobby = view({ viewer: "h", settings });
    expect(describeLobbyPreset(lobby.preset, lobby.basePreset)).toBe("Custom · from Duel");
    const rows = describeLobbySettings(lobby.settings, lobby.basePreset);
    expect(rows.filter((row) => row.changed).map((row) => row.key)).toEqual(["victoryPoints"]);
  });
});

describe("join cue", () => {
  it("plays for the host when someone takes a seat, and at no other change", async () => {
    const { detectLobbyArrival } = await import("../lobbyPresentation.js");
    const alone = view({ viewer: "h", seats: [host] });
    const joined = view({ viewer: "h" });
    expect(detectLobbyArrival(alone, joined)).toBe(true);
    expect(detectLobbyArrival(null, joined)).toBe(false); // first load
    expect(detectLobbyArrival(joined, alone)).toBe(false); // someone left
    expect(detectLobbyArrival(view({ viewer: "g", seats: [guest] }), view({ viewer: "g" }))).toBe(false); // not the host
    expect(detectLobbyArrival(view({ viewer: "g" }), view({ viewer: "g", hostAccountId: "g", seats: [guest] }))).toBe(false); // hand-over
  });
});

describe("switching presets", () => {
  it("asks before a preset replaces custom settings, naming what changes", () => {
    const settings = applyLobbySettingsPatch(resolveLobbyPreset("duel"), { victoryPoints: 12, timer: "fast" });
    const reset = describePresetSwitch(view({ settings }), "duel");
    expect(reset.description).toMatch(/turn timer.*points to win/);
    expect(reset.description).not.toMatch(/discard limit/);
    const change = describePresetSwitch(view({ settings }), "standard");
    expect(change.description).toMatch(/board.*dice.*turn timer.*points to win.*discard limit/);
    expect(change.confirmLabel).not.toBe(reset.confirmLabel);
  });

  it("doesn't ask when nothing custom would be lost", () => {
    expect(describePresetSwitch(view(), "standard")).toBeNull();
    const identical = view({ settings: resolveLobbyPreset("standard"), rulePreferences: { basePreset: "duel" } });
    expect(describePresetSwitch(identical, "standard")).toBeNull();
  });
});

describe("lobby feedback", () => {
  it("preserves an actionable rejection and hides unconfirmed server details", () => {
    const fallback = "Check your lobby.";
    const refused = { status: 429, message: "Please wait before opening another lobby." };
    expect(describeLobbyFailure(refused, fallback)).toBe(refused.message);
    expect(describeLobbyFailure({ status: 500, message: "Internal Server Error" }, fallback)).toBe(fallback);
    expect(describeLobbyFailure(new Error("HTTP 500 Internal Server Error"), fallback)).toBe(fallback);
    expect(describeLobbyFailure(new TypeError("Failed to fetch"), fallback)).not.toContain("Failed to fetch");
  });
});
