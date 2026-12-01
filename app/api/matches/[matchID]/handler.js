import { NextResponse } from "next/server";
import { getLiveMatch } from "../../../../lib/server/matches/getLiveMatch.js";

const errorResponse = (error) =>
  NextResponse.json(
    { error: error?.message ?? "Failed to load match metadata" },
    { status: error?.status ?? 500 }
  );

export const createMatchDetailsRoute =
  ({ fetchImpl = fetch, baseUrl } = {}) =>
  async (_request, { params } = {}) => {
    try {
      const matchID = (await params)?.matchID;
      const match = await getLiveMatch({ matchID, fetchImpl, baseUrl });
      return NextResponse.json(match);
    } catch (error) {
      return errorResponse(error);
    }
  };

export const GET = createMatchDetailsRoute();
