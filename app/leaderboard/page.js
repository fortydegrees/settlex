import { headers } from "next/headers";
import { getSessionAccount } from "../../lib/server/accounts/getSessionAccount.js";
import { getLeaderboard } from "../../lib/server/ratings/getLeaderboard.js";
import { SiteAccountControl } from "../_features/account/SiteAccountMenu.jsx";
import { RouteFilterError } from "../ui/RouteFilterError";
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
  let account, leaderboard;
  try {
    const sessionAccount = await getSessionAccount({ headers: await headers() });
    account = sessionAccount?.account ?? null;
    leaderboard = await getLeaderboard({ ...query, viewerAccountId: account?.id });
  } catch (error) {
    console.error("Failed to load leaderboard", error);
    return <RouteFilterError title="Leaderboard didn’t load" currentPath="/leaderboard" account={<SiteAccountControl initialAccount={account} />} />;
  }

  return (
    <LeaderboardView
      leaderboard={leaderboard}
      links={leaderboardLinks("/leaderboard", query)}
      account={<SiteAccountControl initialAccount={account} />}
    />
  );
}
