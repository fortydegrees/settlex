import { describe, expect, it } from "vitest";
import { applyLobbySettingsPatch, resolveLobbyPreset } from "../../../../../lib/shared/lobbySettings.js";
import { presentLobby } from "../../../../../lib/shared/lobbyState.js";
import {
  describeLobbyPreset,
  describeLobbyPresetDetail,
  describeLobbySettings,
  describeLobbyStatus,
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
    expect(describeLobbyStatus(view({ viewer: "h" }))).toBe("Waiting for Grace to get ready.");
    expect(describeLobbyStatus(view({ viewer: "h", seats: [host, { ...guest, ready: true }] }))).toBe("Everyone's ready. Start when you are.");
    expect(describeLobbyStatus(view({ viewer: "g" }))).toMatch(/tell the host you're ready/);
  });

  it("names a custom lobby after the preset it came from and marks what changed", () => {
    const settings = applyLobbySettingsPatch(resolveLobbyPreset("duel"), { victoryPoints: 12 });
    const lobby = view({ viewer: "h", settings });
    expect(describeLobbyPreset(lobby.preset, lobby.basePreset)).toBe("Custom · from Duel");
    const rows = describeLobbySettings(lobby.settings, lobby.basePreset);
    expect(rows.filter((row) => row.changed).map((row) => row.key)).toEqual(["victoryPoints"]);
  });

  it("says what a custom lobby changed, and describes a preset otherwise", () => {
    const settings = applyLobbySettingsPatch(resolveLobbyPreset("duel"), { victoryPoints: 12, timer: "fast" });
    expect(describeLobbyPresetDetail(view({ settings }))).toBe("Changed from Duel: turn timer, points to win.");
    expect(describeLobbyPresetDetail(view())).toMatch(/15 points/);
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
