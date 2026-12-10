import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { requestLobbyJson } from "../lobbyRequests";
import { registerLobbyPage } from "../useLobbyPagePresence";

vi.mock("../lobbyRequests", () => ({ requestLobbyJson: vi.fn().mockResolvedValue({}) }));

const reports = () => requestLobbyJson.mock.calls.map(([, { body }]) => body);
beforeEach(() => {
  vi.clearAllMocks();
  vi.useFakeTimers();
  vi.stubGlobal("window", Object.assign(new EventTarget(), { setInterval, clearInterval }));
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("lobby page presence", () => {
  it("keeps the host checked in as the creation preview hands off to the room", async () => {
    const closePreview = registerLobbyPage("room", "host-seat");
    const [visit] = reports();
    closePreview();
    const closeRoom = registerLobbyPage("room", "host-seat");
    await Promise.resolve();
    expect(reports()).toEqual([visit]);

    vi.advanceTimersByTime(60_000);
    expect(reports()).toEqual([visit, visit]);
    closeRoom();
    await Promise.resolve();
    expect(reports()).toEqual([visit, visit, { ...visit, open: false }]);
  });

  it("releases immediately on pagehide and restores with a fresh page ID on pageshow", async () => {
    const close = registerLobbyPage("room", "returning-seat");
    const [visit] = reports();
    window.dispatchEvent(new Event("pagehide"));
    expect(reports()).toEqual([visit, { ...visit, open: false }]);
    window.dispatchEvent(new Event("pageshow"));
    const restored = reports()[2];
    expect(restored).toMatchObject({ seatKey: visit.seatKey, open: true });
    expect(restored.pageId).not.toEqual(visit.pageId);
    close();
    await Promise.resolve();
    expect(reports().at(-1)).toEqual({ ...restored, open: false });
  });
});
