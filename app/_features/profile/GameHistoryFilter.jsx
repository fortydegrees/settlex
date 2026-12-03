"use client";

import React from "react";
import { useRouter } from "next/navigation";
import { SegmentedControl } from "../../ui/SegmentedControl";
import { historyHref } from "./profileFormat";

const OPTIONS = [
  { value: "all", label: "All" },
  { value: "people", label: "People" },
  { value: "bots", label: "Bots" },
];

// Changing the filter starts that filter's list from its newest games. The URL is
// the state, so the page stays shareable and works with Back.
export function GameHistoryFilter({ username, value }) {
  const router = useRouter();
  return (
    <SegmentedControl
      label="Opponents"
      density="compact"
      options={OPTIONS}
      value={value}
      onValueChange={(next) => {
        if (next !== value) router.push(historyHref(username, { opponents: next }), { scroll: false });
      }}
    />
  );
}
