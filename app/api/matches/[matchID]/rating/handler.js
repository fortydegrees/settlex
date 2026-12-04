import { NextResponse } from "next/server";
import { getArchivedMatchRating } from "../../../../../lib/server/matches/getArchivedMatchRating.js";
import { getLiveMatch } from "../../../../../lib/server/matches/getLiveMatch.js";
import { getMatchSetupData } from "../../../../../lib/server/matches/matchSetupData.js";

export const createMatchRatingRoute = ({
  getArchivedMatchRating: loadRating = getArchivedMatchRating,
  getLiveMatch: loadLiveMatch = getLiveMatch,
} = {}) => async (_request, { params } = {}) => {
  const matchID = (await params)?.matchID;
  if (!matchID) {
    return NextResponse.json({ error: "matchID is required" }, { status: 400 });
  }

  try {
    const result = await loadRating(matchID);
    if (result) return NextResponse.json(result);

    const liveMatch = await loadLiveMatch({ matchID }).catch((error) => {
      if (error?.status !== 404) throw error;
      return null;
    });
    if (getMatchSetupData(liveMatch)?.matchKind === "public") {
      // Socket and game metadata may have observed the finish at different times.
      return NextResponse.json({ status: "pending" }, { status: 202 });
    }
    // Archiving may have committed and removed the live game since our first read.
    const archived = await loadRating(matchID);
    return archived
      ? NextResponse.json(archived)
      : NextResponse.json({ status: "unrated" }, { status: 404 });
  } catch {
    return NextResponse.json({ error: "Rating information is temporarily unavailable." }, { status: 503 });
  }
};

export const GET = createMatchRatingRoute();
