"use client";

import React, { useState } from "react";
import { Button } from "../../../ui/Button";
import { GlassPillButton } from "../../../ui/GlassPillButton";
import { SegmentedControl } from "../../../ui/SegmentedControl";
import { StatusBanner } from "../../../ui/StatusBanner";
import { getReconnectStatusBannerProps } from "../../matches/session/GlobalReconnectBanner";
import { SiteAccountControl } from "../../account/SiteAccountMenu";
import { SAMPLE_PAGES, SAMPLE_STATES, SamplePage } from "./PageKitSamples";

// Dev-only harness: a sample page plus a floating state switcher. The switcher
// is review chrome, not part of the kit.
export function PageKitDemoClient({ page, initialState = "content" }) {
  const known = SAMPLE_STATES.some((option) => option.value === initialState);
  const [state, setState] = useState(known ? initialState : "content");
  const [showSwitcher, setShowSwitcher] = useState(true);
  const [showBanner, setShowBanner] = useState(false);
  return (
    <>
      <SamplePage key={`${page}-${state}`} page={SAMPLE_PAGES[page] ? page : "history"} state={state} account={<SiteAccountControl />} />
      {/* The global rejoin banner, as an overlay StatusBanner: on kit pages it
          lands in PageFrame's status slot under the header. */}
      <StatusBanner
        show={showBanner}
        overlay
        {...getReconnectStatusBannerProps({ playerName: "BoldTraderYM" })}
        actions={
          <>
            <GlassPillButton className="w-full justify-center sm:w-auto sm:min-w-[11rem]">Rejoin match</GlassPillButton>
            <Button variant="ghost" className="w-full justify-center sm:w-auto" onClick={() => setShowBanner(false)}>
              Dismiss
            </Button>
          </>
        }
      />
      {showSwitcher ? (
        <div className="settlehex-ui-pane fixed bottom-ui-3 left-1/2 z-40 flex w-[min(36rem,calc(100vw-1.5rem))] -translate-x-1/2 flex-col gap-ui-2 p-ui-2 sm:flex-row sm:items-center">
          <SegmentedControl label="Page state" density="compact" value={state} onValueChange={setState} options={SAMPLE_STATES} />
          <button
            type="button"
            aria-pressed={showBanner}
            className="settlehex-ui-focus settlehex-ui-link inline-flex min-h-[2.75rem] shrink-0 items-center justify-center px-ui-2 type-caption text-ink-secondary"
            onClick={() => setShowBanner((value) => !value)}
          >
            Banner
          </button>
          <button
            type="button"
            className="settlehex-ui-focus settlehex-ui-link inline-flex min-h-[2.75rem] shrink-0 items-center justify-center px-ui-2 type-caption text-ink-secondary"
            onClick={() => setShowSwitcher(false)}
          >
            Hide
          </button>
        </div>
      ) : null}
    </>
  );
}
