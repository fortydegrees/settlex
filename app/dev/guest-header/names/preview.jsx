"use client";

import { useRef, useState } from "react";
import { ChevronRightIcon } from "@heroicons/react/20/solid";
import { DEFAULT_AVATAR_EMOJI } from "../../../../lib/shared/playerIdentity";
import { savedIdentity } from "../../../_features/dev/storybook/accountFixtures";
import { GuestFace } from "../../../_features/home/SystemAccountMenu";
import { Button } from "../../../ui/Button";
import { PageFrame, PageHeader, PageSection } from "../../../ui/PageFrame";
import { GuestInvitePreview } from "../join/preview";
import { createNameRoller, suggestions } from "./suggestions";

const allNames = Object.values(suggestions).flat();
const initialRows = [
  "SneakyWolf", "GotAnyOre", "MapleOtter", "CedarKnight", "WilyTrader", "BadgerScout",
  "MerryMason", "PebbleCrab", "LuckySheep", "FoxCaptain", "StormSailor", "NoSevens",
  "DuneFarmer", "KnightShift", "DapperDuck", "OtterBaron", "BusyBuilder", "CloverBee",
].map((name) => allNames.find((entry) => entry.name === name));

export function NameComparison() {
  const [rows, setRows] = useState(initialRows);
  const [selection, setSelection] = useState(null);
  const returnTo = useRef(null);

  // The comparison can be several screens tall on a phone. Show the seats
  // when entering the room and restore the chosen row on the way back.
  function sample({ name, emoji }) {
    return {
      onClick() {
        returnTo.current = { name, y: window.scrollY };
        window.scrollTo(0, 0);
        setSelection({ name, emoji });
      },
      ref(button) {
        if (!button || returnTo.current?.name !== name) return;
        window.scrollTo(0, returnTo.current.y);
        button.focus({ preventScroll: true });
        returnTo.current = null;
      },
    };
  }

  function refresh() {
    const next = createNameRoller({ exclude: [savedIdentity.name, ...rows.map(({ name }) => name)] });
    setRows(rows.map(() => next()));
  }

  if (selection) {
    return <GuestInvitePreview initial={selection} onCompare={() => setSelection(null)} />;
  }

  return (
    <PageFrame nav={[]} account={
      <button type="button" {...sample({ name: "Guest 5806", emoji: DEFAULT_AVATAR_EMOJI })}
        className="settlehex-ui-focus settlehex-ui-sky-ink inline-flex min-h-[2.75rem] cursor-pointer items-center gap-ui-2 rounded-pill type-label">
        <GuestFace emoji={DEFAULT_AVATAR_EMOJI} />
        Guest 5806
      </button>
    }>
      <PageHeader title="Guest names" description={`${allNames.length.toLocaleString("en-GB")} combinations. Pick a name to try it in a lobby.`}
        actions={<Button variant="secondary" onClick={refresh}>More names</Button>} />
      <PageSection flush>
        <div className="grid gap-x-ui-4 sm:grid-cols-2 md:grid-cols-3">
          {rows.map(({ name, emoji }) => (
            <button type="button" key={name} {...sample({ name, emoji })}
              className="settlehex-ui-focus settlehex-ui-motion-feedback flex w-full cursor-pointer items-center gap-ui-3 rounded-control px-ui-3 py-ui-2.5 type-action-small text-ink-primary hover:bg-surface-hover">
              <GuestFace emoji={emoji} />
              {name}
              <ChevronRightIcon className="ml-auto h-4 w-4 text-ink-muted" aria-hidden="true" />
            </button>
          ))}
        </div>
      </PageSection>
    </PageFrame>
  );
}
