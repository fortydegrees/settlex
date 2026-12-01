import { describe, expect, it, vi } from "vitest";
import { createReplayPage } from "../replays/[replayId]/page-content.js";
import { createGMatchPage } from "../g/[matchID]/page-content.js";
import { getMatchCredentialCookieName, readMatchCredentialCookie } from "../../lib/server/session/matchCredentialCookie.js";

const archivedMatch = {
  match: { replayId: "r1", bgioMatchId: "m1" },
  participants: [{ seatId: "0" }, { seatId: "1" }],
  initialState: {}, finalState: {}, log: [],
};

describe("old replay links", () => {
  it.each(["scoped", "legacy", "outsider"])("preserves the %s signed-out perspective through the canonical game URL", async (viewer) => {
    const redirect = vi.fn(url => url);
    const legacyPage = createReplayPage({
      getMatchIdForReplay: async id => id === "r1" ? "m1" : null,
      notFoundImpl: () => "missing",
      redirectImpl: redirect,
    });
    const destination = await legacyPage({ params: Promise.resolve({ replayId: "r1" }) });
    expect(destination).toBe("/g/m1");
    const cookieStore = new Map();
    if (viewer !== "outsider") {
      cookieStore.set(getMatchCredentialCookieName({ matchID: "m1", playerID: "1" }), { value: "seat-one-secret" });
    }
    const canonicalPage = createGMatchPage({
      getMatchPageData: async () => ({ kind: "archived", archivedMatch }),
      getSessionAccount: async () => null,
      headers: () => new Headers(),
      readSeatCredential: seat => readMatchCredentialCookie({ ...seat, cookieStore }),
      buildReplayFrames: () => [{ state: {}, index: 0 }],
      ReplayPageClient: () => null,
    });
    const element = await canonicalPage({ params: { matchID: destination.split("/").pop() } });
    expect(element.props.initialPerspectivePlayerID).toBe(viewer === "outsider" ? null : "1");
  });

  it("returns not found for an unknown replay ID", async () => {
    const page = createReplayPage({
      getMatchIdForReplay: async () => null,
      notFoundImpl: () => "missing",
      redirectImpl: vi.fn(),
    });
    expect(await page({ params: { replayId: "unknown" } })).toBe("missing");
  });
});
