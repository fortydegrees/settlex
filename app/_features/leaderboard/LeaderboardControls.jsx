"use client";

import React, { useTransition } from "react";
import { useRouter } from "next/navigation";
import { LoadMore } from "../../ui/LoadMore";
import { SegmentedControl } from "../../ui/SegmentedControl";

const VIEWS = [
  { value: "top", label: "Top players" },
  { value: "around", label: "Around me" },
];

export function LeaderboardViewPicker({ view, topHref, aroundHref }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();

  return (
    <div aria-busy={pending || undefined}>
      <SegmentedControl
        label="Leaderboard view"
        options={VIEWS}
        value={view}
        onValueChange={(next) => {
          if (!pending && next !== view) {
            startTransition(() => router.push(next === "around" ? aroundHref : topHref, { scroll: false }));
          }
        }}
      />
    </div>
  );
}

export function LeaderboardLoadMore({ shown, total, href }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();


  return (
    <LoadMore
      shown={shown}
      total={total}
      pending={pending}
      onLoadMore={() => startTransition(() => router.push(href, { scroll: false }))}
    />
  );
}
