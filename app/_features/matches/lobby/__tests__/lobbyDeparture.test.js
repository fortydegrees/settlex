import { describe, expect, it, vi } from "vitest";
import { confirmLobbyDeparture } from "../lobbyDeparture";

describe("lobby departure reconciliation", () => {
  const departure = { lobbyId: "room123", action: "leave", accountId: "acct_1" };

  it("accepts an authoritative response or a stale closed link", async () => {
    const request = vi.fn().mockRejectedValue({ code: "LOBBY_CLOSED" });
    await expect(confirmLobbyDeparture({ ...departure, request })).resolves.toEqual({ status: "done" });
    expect(request).toHaveBeenCalledWith("/api/lobbies/room123/leave", {
      method: "POST", body: { accountId: "acct_1" }, keepalive: true,
    });
    expect(request).toHaveBeenCalledTimes(1);
  });

  it("confirms a leave whose response was lost after commit", async () => {
    const request = vi.fn().mockRejectedValueOnce(new Error("Network error"))
      .mockResolvedValueOnce({ status: "open", viewer: { seated: false } });
    await expect(confirmLobbyDeparture({ ...departure, request })).resolves.toEqual({ status: "done" });
  });

  it("recovers the seat if the game started first", async () => {
    const request = vi.fn().mockRejectedValueOnce({ code: "LOBBY_STARTED" })
      .mockResolvedValueOnce({ status: "started", viewer: { seated: true } });
    await expect(confirmLobbyDeparture({ ...departure, request })).resolves.toEqual({ status: "started" });
  });

  it("retains recovery when the network cannot confirm the outcome", async () => {
    const request = vi.fn().mockRejectedValue(new Error("Network error"));
    await expect(confirmLobbyDeparture({ ...departure, request })).resolves.toEqual({ status: "error", message: "Network error" });
    expect(request).toHaveBeenCalledTimes(2);
  });

  it("preserves the original departure after an account switch", async () => {
    const request = vi.fn().mockRejectedValue({ code: "ACCOUNT_CHANGED", message: "Switch back" });
    await expect(confirmLobbyDeparture({ ...departure, request })).resolves.toEqual({ status: "error", message: "Switch back" });
    expect(request).toHaveBeenCalledTimes(1);
  });
});
