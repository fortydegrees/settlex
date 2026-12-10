import { describe, expect, it, vi } from "vitest";
import { requestLobbyAdmission } from "../lobbyRequests";

const base = "/api/lobbies/example";

describe("lobby admission", () => {
  it("recovers a committed seat after a lost reply without repeating the write", async () => {
    const room = { viewer: { seated: true } };
    const request = vi.fn().mockRejectedValueOnce(new TypeError("lost reply")).mockResolvedValueOnce(room);
    await expect(requestLobbyAdmission(base, "arrive", "original", request)).resolves.toBe(room);
    expect(request.mock.calls).toEqual([[`${base}/arrive`, { method: "POST", accountId: "original" }], [base, { accountId: "original" }]]);
  });

  it.each([null, { viewer: { seated: false } }])("retains the failure when the original seat cannot be confirmed", async room => {
    const failure = new TypeError("lost reply");
    const request = vi.fn().mockRejectedValueOnce(failure).mockResolvedValueOnce(room);
    await expect(requestLobbyAdmission(base, "join", "original", request)).rejects.toBe(failure);
    expect(request).toHaveBeenCalledTimes(2);
  });

  it("returns a definite rejection immediately", async () => {
    const full = Object.assign(new Error("Lobby full"), { status: 409 });
    const request = vi.fn().mockRejectedValue(full);
    await expect(requestLobbyAdmission(base, "join", "original", request)).rejects.toBe(full);
    expect(request).toHaveBeenCalledOnce();
  });
});
