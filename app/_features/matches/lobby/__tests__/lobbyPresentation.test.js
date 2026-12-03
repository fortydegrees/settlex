import { describe, expect, it } from "vitest";
import { resolveLobbyView } from "../lobbyPresentation.js";

const seats = [
  { id: "0", occupied: true, isHost: true, name: "Ada" },
  { id: "1", occupied: false, isHost: false, name: null },
];

describe("resolveLobbyView", () => {
  it("shows the host, a seated guest, and a visitor their own room", () => {
    const open = { status: "open", seats };
    expect(resolveLobbyView({ lobbyState: open, seatedPlayerID: "0" })).toBe("host");
    expect(resolveLobbyView({ lobbyState: open, seatedPlayerID: null })).toBe("visitor");
    const full = { status: "full", seats: [seats[0], { ...seats[1], occupied: true, name: "Grace" }] };
    expect(resolveLobbyView({ lobbyState: full, seatedPlayerID: "1" })).toBe("guest");
  });

  it("does not trust a remembered seat that someone else now holds", () => {
    expect(resolveLobbyView({ lobbyState: { status: "open", seats }, seatedPlayerID: "1" })).toBe("visitor");
  });

  it("hands started lobbies to the game: players play, everyone else watches", () => {
    const started = { status: "started", seats: [seats[0], { ...seats[1], occupied: true }] };
    expect(resolveLobbyView({ lobbyState: started, seatedPlayerID: "0" })).toBe("playing");
    expect(resolveLobbyView({ lobbyState: started, seatedPlayerID: null })).toBe("spectating");
    expect(resolveLobbyView({ lobbyState: { status: "closed", seats }, seatedPlayerID: "0" })).toBe("closed");
  });
});
