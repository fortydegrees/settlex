import { headers } from "next/headers";
import { getSessionAccount } from "../../lib/server/accounts/getSessionAccount.js";
import { getLeaderboard } from "../../lib/server/ratings/getLeaderboard.js";
import { SiteAccountControl } from "../_features/account/SiteAccountMenu.jsx";
import { LeaderboardView } from "../_features/leaderboard/LeaderboardView.jsx";
import { leaderboardLinks, readLeaderboardQuery } from "../_features/leaderboard/leaderboardNavigation.js";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Leaderboard",
  description: "See the latest SettleHex ratings for public 1v1 duels.",
  alternates: { canonical: "/leaderboard" },
};

export default async function LeaderboardPage({ searchParams }) {
  const query = readLeaderboardQuery(await searchParams);
  const sessionAccount = await getSessionAccount({ headers: await headers() });
  const account = sessionAccount?.account ?? null;
  const leaderboard = await getLeaderboard({ ...query, viewerAccountId: account?.id });

  return (
    <LeaderboardView
      leaderboard={leaderboard}
      links={leaderboardLinks("/leaderboard", query)}
      account={<SiteAccountControl initialAccount={account} />}
    />
  );
}
