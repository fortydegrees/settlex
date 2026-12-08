import { createElement as h } from "react";
import { headers } from "next/headers";
import { notFound } from "next/navigation";
import { getSessionAccount } from "../../../lib/server/accounts/getSessionAccount.js";
import { getMatchPageData } from "../../../lib/server/matches/getMatchPageData.js";
import { buildReplayFrames } from "../../../lib/server/replays/buildReplayFrames.js";
import { buildArchivedReplayPayload } from "../../../lib/server/replays/buildArchivedReplayPayload.js";
import { readMatchCredentialCookie } from "../../../lib/server/session/matchCredentialCookie.js";

const readLivePlayerIDs = (liveMatch) => {
  const players = liveMatch?.players;
  if (Array.isArray(players)) {
    return players
      .map((player) => player?.id)
      .filter((playerID) => playerID != null)
      .map(String);
  }
  if (players && typeof players === "object") {
    return Object.values(players)
      .map((player) => player?.id)
      .filter((playerID) => playerID != null)
      .map(String);
  }
  return [];
};

const resolveInitialSeatCredential = async ({
  matchID,
  requestedPlayerID,
  liveMatch,
  readSeatCredential,
}) => {
  const playerIDs =
    requestedPlayerID != null
      ? [String(requestedPlayerID)]
      : readLivePlayerIDs(liveMatch);

  for (const playerID of playerIDs) {
    const credentials = await readSeatCredential({
      matchID,
      playerID,
    });

    if (credentials) {
      return { playerID, credentials };
    }
  }

  return {
    playerID: requestedPlayerID ?? null,
    credentials: null,
  };
};

export const resolveArchivedPerspectivePlayerID = async ({
  matchID,
  participants = [],
  accountId = null,
  readSeatCredential,
}) => {
  const accountParticipant = participants.find(
    (participant) =>
      accountId != null &&
      String(participant.accountId) === String(accountId)
  );
  if (accountParticipant?.seatId != null) {
    return String(accountParticipant.seatId);
  }
  for (const participant of participants) {
    const playerID = String(participant.seatId);
    if (await readSeatCredential({ matchID, playerID })) return playerID;
  }
  return null;
};

export const createGMatchPage = ({
  getMatchPageData: getMatchPageDataImpl = getMatchPageData,
  buildReplayFrames: buildReplayFramesImpl = buildReplayFrames,
  readSeatCredential: readSeatCredentialImpl = readMatchCredentialCookie,
  getSessionAccount: getSessionAccountImpl = getSessionAccount,
  headers: headersImpl = headers,
  MatchPageClient: MatchPageClientImpl = null,
  ReplayPageClient: ReplayPageClientImpl = null,
  ReplayStatusPage: ReplayStatusPageImpl = null,
  UnavailableMatchPage: UnavailableMatchPageImpl = null,
  notFoundImpl = notFound,
} = {}) =>
  async function GMatchPage({ params, searchParams }) {
    params = await params;
    searchParams = await searchParams;
    if (!params?.matchID) {
      return notFoundImpl();
    }

    const pageData = await getMatchPageDataImpl(params.matchID);

    if (pageData?.kind === "postgame-preparing") {
      const ReplayStatusPageResolved =
        ReplayStatusPageImpl ??
        (await import("../../_features/replay/components/ReplayStatusPage.jsx"))
          .ReplayStatusPage;

      return h(ReplayStatusPageResolved, {
        matchID: params.matchID,
        status: "preparing",
      });
    }

    if (pageData?.kind === "live") {
      const requestedPlayerID = searchParams?.playerID ?? null;
      const initialSeat = await resolveInitialSeatCredential({
        matchID: params?.matchID,
        requestedPlayerID,
        liveMatch: pageData.liveMatch ?? null,
        readSeatCredential: readSeatCredentialImpl,
      });
      const MatchPageClientResolved =
        MatchPageClientImpl ??
        (await import("../../_features/matches/room/MatchPageClient.js"))
          .MatchPageClient;

      return h(MatchPageClientResolved, {
        matchID: params?.matchID,
        initialPlayerID: initialSeat.playerID,
        initialCredentials: initialSeat.credentials,
        initialLiveMatch: pageData.liveMatch ?? null,
      });
    }

    if (pageData?.kind === "archived") {
      const archivedMatch = pageData.archivedMatch;
      let payload;
      try {
        payload = buildArchivedReplayPayload(archivedMatch, { buildReplayFrames: buildReplayFramesImpl });
      } catch (error) {
        const ReplayStatusPageResolved =
          ReplayStatusPageImpl ??
          (await import("../../_features/replay/components/ReplayStatusPage.jsx"))
            .ReplayStatusPage;
        return h(ReplayStatusPageResolved, {
          matchID: params.matchID,
          status: "invalid",
        });
      }
      const ReplayPageClientResolved =
        ReplayPageClientImpl ??
        (await import("../../_features/replay/ReplayPageClient.js"))
          .ReplayPageClient;

      let accountId = null;
      try {
        const sessionAccount = await getSessionAccountImpl({
          headers: await headersImpl(),
        });
        accountId = sessionAccount?.account?.id ?? null;
      } catch (error) {
        accountId = null;
      }
      const initialPerspectivePlayerID =
        await resolveArchivedPerspectivePlayerID({
          matchID: params.matchID,
          participants: archivedMatch.participants,
          accountId,
          readSeatCredential: readSeatCredentialImpl,
        });

      // Older archives lack a match kind. The return endpoint checks the
      // player's membership in the original private room before reopening it.
      const matchKind = archivedMatch.match?.matchKind;
      const canReturn = initialPerspectivePlayerID != null && (matchKind == null || matchKind === "lobby");
      return h(ReplayPageClientResolved, {
        ...payload,
        returnMatchID: canReturn ? params.matchID : null,
        initialFrameIndex: 0,
        initialPerspectivePlayerID,
      });
    }

    const UnavailableMatchPageResolved =
      UnavailableMatchPageImpl ??
      (await import("./UnavailableMatchPage.jsx")).UnavailableMatchPage;

    return h(UnavailableMatchPageResolved, {
      matchID: params.matchID,
    });
  };

const GMatchPage = createGMatchPage();

export default GMatchPage;
