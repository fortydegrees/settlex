"use client";

import React, { useTransition } from "react";
import { useRouter } from "next/navigation";
import { LoadMore } from "../../ui/LoadMore";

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
