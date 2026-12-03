"use client";

import React, { useMemo, useState } from "react";
import { LoadMore } from "../../ui/DataList.jsx";
import { ProfileGameList } from "./ProfileGameList";
import { appendNewGames, historyApiHref } from "./profileFormat";

// The full history, under month headings, with older games loaded in place
// as the list scrolls (Load more stays for keyboards and errors). The
// server renders the first page; each later page is asked for by the
// previous page's cursor, so games finished meanwhile don't shift it.
export function GameHistoryList({ username, opponents, initialGames, total, initialCursor, now }) {
  const [games, setGames] = useState(initialGames);
  const [cursor, setCursor] = useState(initialCursor ?? null);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const nowDate = useMemo(() => new Date(now), [now]);
  const hasMore = cursor != null;

  const loadMore = async () => {
    if (!cursor) return;
    setPending(true);
    setError("");
    try {
      const response = await fetch(historyApiHref(username, { cursor, opponents }));
      if (!response.ok) throw new Error(`games ${response.status}`);
      const page = await response.json();
      setGames((shown) => appendNewGames(shown, page.games ?? []));
      setCursor(page.hasMore && page.nextCursor ? page.nextCursor : null);
    } catch {
      setError("Older games didn’t load.");
    } finally {
      setPending(false);
    }
  };

  // The count is from when the page opened; whether more remain comes from
  // the cursor, so a stale count can't keep the list asking.
  const shownTotal = hasMore ? Math.max(total, games.length + 1) : games.length;

  return (
    <div className="flex flex-col">
      <ProfileGameList games={games} now={nowDate} label="Finished games" groupByMonth />
      <LoadMore
        shown={games.length}
        total={shownTotal}
        hasMore={hasMore}
        pending={pending}
        error={error}
        onLoadMore={loadMore}
        autoLoad
      />
    </div>
  );
}
