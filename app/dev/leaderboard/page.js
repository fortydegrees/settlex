import { notFound } from "next/navigation";
import { RouteFilterError } from "../../ui/RouteFilterError";
import { LeaderboardView } from "../../_features/leaderboard/LeaderboardView.jsx";
import { leaderboardLinks, readLeaderboardQuery } from "../../_features/leaderboard/leaderboardNavigation.js";
import { LEADERBOARD_PRESETS, leaderboardFixture } from "./fixtures.js";

export const metadata = { title: "Leaderboard review", robots: { index: false, follow: false } };

export default async function LeaderboardReview({ searchParams }) {
  if (process.env.NODE_ENV !== "development") notFound();
  const query = await searchParams ?? {};
  const options = readLeaderboardQuery(query);
  const preset = LEADERBOARD_PRESETS.includes(query.preset) ? query.preset : "populated";
  if (preset === "filter-failure" && options.view === "around") {
    return <RouteFilterError title="Leaderboard didn’t load" currentPath="/leaderboard" />;
  }
  return (
    <LeaderboardView
      leaderboard={leaderboardFixture(preset, options)}
      links={leaderboardLinks("/dev/leaderboard", options, preset)}
    />
  );
}
