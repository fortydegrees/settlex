import { describe, expect, it } from "vitest";
import { applyLobbySettingsPatch, resolveLobbyPreset } from "../../../../../lib/shared/lobbySettings.js";
import { presentLobby } from "../../../../../lib/shared/lobbyState.js";
import {
  describeLobbyHeadline,
  describeLobbyPreset,
  describePresetSwitch,
  describeLobbySettings,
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
  it("gives the host, a seated guest and a visitor their own room", () => {
    expect(resolveLobbyView(view({ viewer: "h" }))).toBe("host");
    expect(resolveLobbyView(view({ viewer: "g" }))).toBe("guest");
    expect(resolveLobbyView(view({ viewer: null, seats: [host] }))).toBe("visitor");
  });

  it("sends players into a started game and everyone else to watch it", () => {
    expect(resolveLobbyView(view({ viewer: "g", status: "started", gameMatchID: "m1" }))).toBe("playing");
    expect(resolveLobbyView(view({ viewer: null, status: "started", gameMatchID: "m1" }))).toBe("spectating");
  });

  it("tells the host who they're waiting on, and the guest what to do next", () => {
    expect(describeLobbyHeadline(view({ viewer: "h", seats: [host] }))).toEqual({
      title: "Waiting for an opponent…",
      hint: "Starts when someone takes the open seat",
    });
    expect(describeLobbyHeadline(view({ viewer: "h" }))).toEqual({ title: "Waiting for Grace", hint: "Grace isn't ready yet" });
    expect(describeLobbyHeadline(view({ viewer: "h", seats: [host, { ...guest, ready: true }] }))).toEqual({ title: "Everyone's ready", hint: "" });
    expect(describeLobbyHeadline(view({ viewer: "g" }))).toEqual({ title: "Check the rules, then ready up", hint: "Ada starts once you're ready" });
    expect(describeLobbyHeadline(view({ viewer: "g", seats: [host, { ...guest, ready: true }] })).hint).toBe("Waiting for Ada to start");
  });

  it("invites a visitor into the open seat, and says when there isn't one", () => {
    expect(describeLobbyHeadline(view({ viewer: null, seats: [host] })).title).toBe("Ada invited you");
    expect(describeLobbyHeadline(view({ viewer: null, seats: [host], visibility: "public" })).title).toBe("Take the open seat");
    expect(describeLobbyHeadline(view({ viewer: null })).title).toBe("This lobby is full");
  });

  it("says why a lobby closed", () => {
    expect(describeLobbyHeadline(view({ viewer: "g", status: "closed", closedReason: "host-closed" }))).toEqual({
      title: "This lobby has closed",
      hint: "The host closed it",
    });
  });

  it("tells both players the game is starting while the match is being made", () => {
    const starting = { seats: [host, { ...guest, ready: true }], startingAt: now };
    for (const viewer of ["h", "g"]) {
      const lobby = view({ viewer, ...starting });
      expect(lobby).toMatchObject({ starting: true, canStart: false });
      expect(describeLobbyHeadline(lobby).title).toBe("Starting the game…");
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
    expect(describePresetSwitch(view({ settings }), "duel")).toEqual({
      title: "Switch to Duel?",
      description: "Your turn timer and points to win go back to Duel's settings.",
      confirmLabel: "Use Duel",
    });
    expect(describePresetSwitch(view({ settings }), "standard").description).toBe("Your board, dice, turn timer, points to win and discard limit go back to Standard's settings.");
  });

  it("doesn't ask when nothing custom would be lost", () => {
    expect(describePresetSwitch(view(), "standard")).toBeNull();
  });
});
