import { notFound, redirect } from "next/navigation";
import { getMatchIdForReplay } from "../../../lib/server/replays/getArchivedReplay.js";

export const createReplayPage = ({
  getMatchIdForReplay: lookup = getMatchIdForReplay,
  notFoundImpl = notFound,
  redirectImpl = redirect,
} = {}) => async function ReplayPage({ params }) {
  const matchID = await lookup((await params)?.replayId);
  return matchID ? redirectImpl(`/g/${encodeURIComponent(matchID)}`) : notFoundImpl();
};

export default createReplayPage();
