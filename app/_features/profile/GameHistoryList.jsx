"use client";

import React, { useMemo, useState } from "react";
import { LoadMore } from "../../ui/DataList.jsx";
import { ProfileGameColumns, ProfileGameList } from "./ProfileGameList";
import { appendNewGames, groupGamesByMonth, historyApiHref, nextHistoryPage } from "./profileFormat";

// The full history, grouped by month, with older games loaded in place. The
// server renders the first page; later pages come from the public games API.
export function GameHistoryList({ username, opponents, initialGames, total, pageSize, now }) {
  const [games, setGames] = useState(initialGames);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const nowDate = useMemo(() => new Date(now), [now]);
  const groups = groupGamesByMonth(games);

  const loadMore = async () => {
    setPending(true);
    setError("");
    try {
      const response = await fetch(historyApiHref(username, { page: nextHistoryPage(games.length, pageSize), opponents }));
      if (!response.ok) throw new Error(`games ${response.status}`);
      const page = await response.json();
      setGames((shown) => appendNewGames(shown, page.games ?? []));
    } catch {
      setError("Older games didn’t load.");
    } finally {
      setPending(false);
    }
  };

  return (
    <div className="flex flex-col gap-ui-2">
      <ProfileGameColumns />
      {groups.map((group) => (
        <section key={group.label} aria-label={group.label} className="flex flex-col gap-ui-1">
          <h3 className="settlehex-ui-label px-ui-2 pt-ui-3 sm:px-ui-3">{group.label}</h3>
          <ProfileGameList games={group.games} now={nowDate} />
        </section>
      ))}
      <LoadMore shown={games.length} total={total} pending={pending} error={error} onLoadMore={loadMore} />
    </div>
  );
}
