import React from "react";
import { SiteHeader } from "../../ui/PageFrame";
import { StatusSlot } from "../../ui/StatusSlot";
import { SETTLEHEX_TABLE_BACKGROUND } from "../theme/backgrounds";
import { HomeDemoBoardPoster } from "./demo/HomeDemoBoardPoster";

export function OpeningHomeTable({ account }) {
  return (
    <main className="fixed inset-0 overflow-hidden text-ink-primary" style={{ background: SETTLEHEX_TABLE_BACKGROUND }}>
      <HomeDemoBoardPoster />
      <div className="absolute inset-x-0 top-0 z-30">
        <SiteHeader currentPath="/" account={account} />
        <StatusSlot className="mx-auto w-full min-w-0 px-ui-3 sm:px-ui-6" />
      </div>
      <p role="status" className="absolute inset-x-0 bottom-6 flex items-center justify-center gap-ui-2 type-label">
        <span aria-hidden="true" className="settlehex-ui-spinner" />Opening home…
      </p>
    </main>
  );
}
