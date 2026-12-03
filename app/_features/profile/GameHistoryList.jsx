"use client";

import React, { useMemo, useState } from "react";
import { LoadMore } from "../../ui/DataList.jsx";
import { ProfileGameList } from "./ProfileGameList";
import { appendNewGames, historyApiHref, nextHistoryPage } from "./profileFormat";

// The full history, under month headings, with older games loaded in place
// as the list scrolls (Load more stays for keyboards and errors). The
// server renders the first page; later pages come from the public games API.
export function GameHistoryList({ username, opponents, initialGames, total, pageSize, now }) {
  const [games, setGames] = useState(initialGames);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const nowDate = useMemo(() => new Date(now), [now]);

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
    <div className="flex flex-col">
      <ProfileGameList games={games} now={nowDate} label="Finished games" groupByMonth />
      <LoadMore shown={games.length} total={total} pending={pending} error={error} onLoadMore={loadMore} autoLoad />
    </div>
  );
}
