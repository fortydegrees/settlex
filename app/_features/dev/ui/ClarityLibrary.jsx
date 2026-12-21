"use client";

import React, { useState } from "react";
import { Cog6ToothIcon, XMarkIcon } from "@heroicons/react/24/outline";
import { Button } from "../../../ui/Button";
import { DataList } from "../../../ui/DataList";
import { IconButton } from "../../../ui/IconButton";
import { Input } from "../../../ui/Input";
import { MetaDisclosure } from "../../../ui/MetaDisclosure";
import { Select } from "../../../ui/Select";
import { Tooltip, TooltipProvider } from "../../../ui/Tooltip";
import { BrandWordmark } from "../../../ui/DisplayText";
import { InlineNotice } from "../../../ui/InlineNotice";
import { Panel } from "../../../ui/Panel";
import { SwatchPicker } from "../../../ui/SwatchPicker";
import { Switch } from "../../../ui/Switch";
import { colours, radii, variables } from "../../../ui/theme.cjs";
import { IdentityModal } from "../../account/IdentityModal";
import { GameSettingsDialog } from "../../game/dialogs/GameInfoDialogs";
import { GameLogPanel } from "../../game/feed/GameLogPanel";
import { ResourceDisplayContext, RESOURCE_DISPLAY_OPTIONS as resources } from "../../game/hud/resourceDisplay";
import { SearchingModal } from "../../home/SearchingModal";
import { DEFAULT_PLAYER_COLOR_ID, getPlayerColorOption, PLAYER_COLOR_PICKER_OPTIONS } from "../../theme/playerColors";


import { getMatchAlertDisplayState } from "../../../../lib/shared/matchAlertState";
import { SegmentedControl } from "../../../ui/SegmentedControl";
import { StatusBanner } from "../../../ui/StatusBanner";
import { Tabs, TabsList, TabsPanel } from "../../../ui/Tabs";
import { AccountEntryModal } from "../../account/AccountEntryModal";
import { ResignConfirmDialog } from "../../game/dialogs/ResignConfirmDialog";
import { IdlePromptModal } from "../../game/dialogs/IdlePromptModal";
import { FeedTokenRow } from "../../game/feed/FeedTokenRow";
import { buildSystemActions, HomeGameModeDock } from "../../home/HomeTitleChrome";
import { EmptyLobbyList } from "../../matches/lobby/LobbyBrowser";
import { MatchAlertControl } from "../../matches/alerts/MatchAlertControl";
import { MatchAlertPrompt } from "../../matches/alerts/MatchAlertDialog";
import { getReconnectStatusBannerProps } from "../../matches/session/GlobalReconnectBanner";
import { ProfileAvatar } from "../../profile/ProfileParts";
import { SETTLEHEX_TABLE_BACKGROUND } from "../../theme/backgrounds";
import styles from "./ClarityLibrary.module.css";

// Excerpts from setup, the first roll and the last turn. The omitted turns
// keep both kinds of divider and a seekable result visible together.
const entries = [
  { id: "house", type: "build:settlement", actorId: "0", turn: 4, data: { initialPlacement: true } },
  { id: "road", type: "build:road", actorId: "0", turn: 4, data: { initialPlacement: true } },
  { id: "main", type: "phase:main", turn: 4 },
  { id: "first", type: "roll", actorId: "0", turn: 5, data: { dice: [3, 5] } },
  { id: "last", type: "roll", actorId: "0", turn: 47, data: { dice: [2, 4] } },
  { id: "gain", type: "resource:gain", actorId: "0", turn: 47, data: { resources: { Ore: 1 } } },
  { id: "buy", type: "dev:buy", actorId: "0", turn: 47 },
  { id: "win", type: "game:over", actorId: "0", turn: 47, data: { winnerId: "0" } },
];

const timings = [
  ["Press", "press"], ["Lift", "feedback"], ["Fade", "fade-duration"], ["Select", "selection"],
  ["Open", "reveal"], ["Close", "exit"], ["Reshape", "resize"], ["Arrive / update", "update"],
  ["Row in", "row-in"], ["Row out", "row-out"],
];


const modes = buildSystemActions({ botEnabled: true });
const demoProfile = { name: "HarbourFox", emoji: "🦊", color: DEFAULT_PLAYER_COLOR_ID };
const searching = { phase: "searching", startedAt: 1 };
const login = { emailOtp: true, socialProviders: ["google", "discord"] };
const delay = () => new Promise(resolve => setTimeout(resolve, 950));
const sections = ["Controls", "Feedback", "Motion", "Foundations", "Compare"];

function Note({ children }) {
  return <p className="type-body-small text-ink-secondary">{children}</p>;
}

function PlayDock() {
  const [active, setActive] = useState(null);
  return (
    <div className={styles.dock}>
      <HomeGameModeDock showHints actions={modes} isBusy={Boolean(active)} activeActionId={active}
        onSelectMode={async id => { setActive(id); await delay(); setActive(null); }} />
    </div>
  );
}

function Log({ player, resourceDisplay }) {
  const [current, setCurrent] = useState("buy");
  return (
    <ResourceDisplayContext.Provider value={resourceDisplay}>
      <GameLogPanel rootClassName="settlehex-game-screen w-full"
        panelClassName="settlehex-ui-hud flex h-[26rem] min-h-0 flex-col overflow-hidden select-text"
        entries={entries} themeId="emoji" playerMap={{ 0: player }}
        activeEntryKey={current} onEntrySelect={setCurrent} />
    </ResourceDisplayContext.Provider>
  );
}

const columns = [
  { key: "name", header: "Player", primary: true,
    lead: row => <ProfileAvatar size="row" emoji={row.emoji} color={row.color} />,
    render: row => <span className="block truncate type-action-small">{row.name}</span> },
  { key: "rating", header: "Rating", numeric: true, width: "4rem" },
  { key: "games", header: "Games", numeric: true, phone: "meta", width: "4rem", metaRender: row => `${row.games} games` },
];

function FieldExamples({ player }) {
  const [query, setQuery] = useState("");
  const [sort, setSort] = useState("rating");
  const [open, setOpen] = useState(false);
  const input = React.useRef(null);
  const rows = [
    { id: "owl", name: "OreAndOrder", emoji: "🦉", color: getPlayerColorOption("teal").id, rating: 1638, games: 34 },
    { id: "self", ...player, rating: 1574, games: 18 },
    { id: "bear", name: "Tidewater", emoji: "🐻", color: getPlayerColorOption("royal").id, rating: 1498, games: 56 },
  ].filter(row => row.name.toLowerCase().includes(query.trim().toLowerCase())).sort((a, b) => b[sort] - a[sort]);

  return (
    <div className={styles.grid}>
      <Panel title="Fields & rows" bodyClassName="space-y-ui-3">
        <div className="flex items-end gap-ui-2">
          <label className="grid min-w-0 flex-1 gap-ui-1 type-label">Player
            <Input type="text" ref={input} value={query} placeholder="Filter by name" onChange={e => setQuery(e.target.value)} />
          </label>
          <TooltipProvider>
            <Tooltip label="Clear filter">
              <IconButton aria-label="Clear filter" variant="subtle" disabled={!query}
                onClick={() => { setQuery(""); input.current?.focus(); }}>
                <XMarkIcon aria-hidden="true" />
              </IconButton>
            </Tooltip>
          </TooltipProvider>
          <label className="grid gap-ui-1 type-label">Sort by
            <Select value={sort} onChange={e => setSort(e.target.value)}>
              <option value="rating">Rating</option>
              <option value="games">Games</option>
            </Select>
          </label>
        </div>
        <DataList live label="Player sample" columns={columns} rows={rows} currentKey="self" currentTag="You"
          empty={<p role="status" className="py-ui-4 text-center type-body-small">No matching players</p>} />
      </Panel>
      <Panel title="Hints & details" bodyClassName="space-y-ui-3">
        <Note>Type a name, then hover or focus the clear button. A tooltip names an icon. Use a disclosure for optional detail that should stay open while someone reads it.</Note>
        <MetaDisclosure label="About ratings" ariaLabel="About ratings" align="start" open={open} onOpenChange={setOpen}>
          <Note>Ranked games against people count towards your rating. Bot games and custom lobbies don’t.</Note>
        </MetaDisclosure>
        <Note>Change the sort order. The highlight follows your player through the list.</Note>
      </Panel>
    </div>
  );
}

function Controls({ show, player, setPlayer, resourceDisplay, setResourceDisplay }) {
  return (
    <div className="grid gap-ui-5">
      <PlayDock />
      <div className={styles.grid}>
        <div className="grid min-w-0 gap-ui-5">
          <Panel title="Buttons & dialogs" bodyClassName="space-y-ui-4">
            <div className="flex flex-wrap items-center gap-ui-3">
              <Button size="lg" onClick={() => show("login")}>Log in</Button>
              <Button size="lg" variant="secondary" onClick={() => show("profile")}>Edit profile</Button>
              <Button variant="utility" onClick={() => show("settings")}>
                <Cog6ToothIcon className="h-5 w-5" aria-hidden="true" />Game settings
              </Button>
            </div>
            <Note>Heavy buttons start a game. A solid face commits a choice. Quiet tools stay within reach during play.</Note>
            <div className="settlehex-ui-inset p-ui-3">
              <Note>Try the dock to see a short wait. To preview login, use a made-up email and any six digits. Nothing is sent.</Note>
            </div>
          </Panel>
          <Panel title="Player identity" bodyClassName="space-y-ui-4">
            <div className="flex items-center gap-ui-3">
              <ProfileAvatar emoji={player.emoji} color={player.color} size="header" />
              <span className="min-w-0 truncate type-section">{player.name}</span>
              <Button size="sm" variant="subtle" className="ml-auto" onClick={() => show("profile")}>Edit avatar</Button>
            </div>
            <SwatchPicker compact options={PLAYER_COLOR_PICKER_OPTIONS} value={player.color}
              onChange={color => setPlayer({ ...player, color })} />
            <Note>Choose a colour or change the emoji. Follow the same player from the log to the duel invitation.</Note>
          </Panel>
        </div>
        <section aria-label="Replay excerpt" className="grid min-w-0 gap-ui-4">
          <Log player={player} resourceDisplay={resourceDisplay} />
          <div className="settlehex-ui-pane space-y-ui-3 p-ui-4">
            <SegmentedControl label="Resource art" options={resources} value={resourceDisplay} onValueChange={setResourceDisplay} />
            <Note>A short replay excerpt. Select a row, then the win. Gold marks the result. The pale wash follows your place.</Note>
          </div>
        </section>
      </div>
      <FieldExamples player={player} />
    </div>
  );
}

function Feedback({ show, player, alerts, fail, setFail }) {
  const [banner, setBanner] = useState("rejoin");
  const failure = banner === "error";
  return (
    <div className="grid gap-ui-5">
      <div className={styles.grid}>
        <div className="grid gap-ui-5">
          <Panel title="The whole table" bodyClassName="space-y-ui-4">
            <StatusBanner show={Boolean(banner)}
              {...(failure ? { variant: "danger", title: "Couldn’t reach SettleHex. Check your connection and try again.", onDismiss: () => setBanner(null) }
                : getReconnectStatusBannerProps({ playerName: player.name }))}
              actions={failure ? null : <>
                <Button variant="subtle" onClick={() => setBanner(null)}>Rejoin match</Button>
                <Button variant="ghost" onClick={() => setBanner(null)}>Dismiss</Button>
              </>} />
            <div className="flex flex-wrap gap-ui-2">
              <Button size="sm" variant="secondary" onClick={() => setBanner("rejoin")}>Show rejoin</Button>
              <Button size="sm" variant="secondary" onClick={() => setBanner("error")}>Show connection error</Button>
            </div>
            <Note>Pressing Start before everyone is ready puts a message in chat. Show a banner if the host loses the connection.</Note>
          </Panel>
          <Panel title="One control" bodyClassName="space-y-ui-4">
            <MatchAlertControl {...alerts} />
            <Switch checked={fail} onCheckedChange={setFail}>Fail the next request</Switch>
            <Note>Try the action twice. A retry stays beside the control that failed. This also works for the duel and idle dialogs.</Note>
          </Panel>
        </div>
        <div className="grid gap-ui-5">
          <Panel title="A decision" bodyClassName="space-y-ui-4">
            <div className="grid gap-ui-2">
              <Button variant="secondary" onClick={() => show("search")}>Find a table</Button>
              <Button variant="secondary" onClick={() => show("duel")}>Duel invitation</Button>
              <Button variant="secondary" onClick={() => show("idle")}>Idle warning</Button>
              <Button variant="subtle" onClick={() => show("resign")}>Resign confirmation</Button>
            </div>
            <Note>Interrupt when someone must choose or could lose their place. Name the consequence. Give the safest action a clear label.</Note>
          </Panel>
          <Panel title="An empty table" bodyClassName="space-y-ui-4">
            <EmptyLobbyList />
            <Note>Use a familiar game piece. The page already has Create lobby.</Note>
          </Panel>
        </div>
      </div>
      <Panel title="When would a toast help?">
        <Note>Only when a brief confirmation is safe to miss and the original control has gone away. A copied link can say “Copied” on the button. A failed start needs to stay visible. Neither needs a toast.</Note>
      </Panel>
    </div>
  );
}

function Motion({ show, resourceDisplay, setResourceDisplay }) {
  const [notice, setNotice] = useState(false);
  const [pending, setPending] = useState(false);
  return (
    <div className={styles.grid}>
      <div className="grid gap-ui-5">
        <Panel title="Press, release & wait" bodyClassName="space-y-ui-4">
          <div className="flex flex-wrap items-center gap-ui-4">
            <Button heavy size="xl" onClick={() => show("search")}>Ranked 1v1</Button>
            <Button size="lg" variant="secondary" pending={pending} pendingLabel="Saving…"
              onClick={async () => { setPending(true); await delay(); setPending(false); }}>Save changes</Button>
          </div>
          <Note>Hold the play button, then release. Try Keep waiting, then Cancel. A press answers your finger immediately. A pending label holds its place while the answer comes back.</Note>
        </Panel>
        <Panel title="Select, reveal & reverse" bodyClassName="space-y-ui-4">
          <SegmentedControl label="Resource style" options={resources} value={resourceDisplay} onValueChange={setResourceDisplay} />
          <div>
            <Switch checked={notice} onCheckedChange={setNotice}>Show an error</Switch>
            <InlineNotice className="pt-ui-3 type-body-small text-ink-danger">
              {notice && "Your profile wasn’t saved. Try again."}
            </InlineNotice>
          </div>
          <Button variant="utility" onClick={() => show("profile")}>Open profile</Button>
          <Note>Reverse a switch mid-move. Open All emoji and go back. Press Escape and check where keyboard focus lands.</Note>
        </Panel>
      </div>
      <Panel title="Timing" bodyClassName="space-y-ui-4">
        <dl className="grid gap-ui-2">
          {timings.map(([label, token]) => {
            const duration = variables[`--settlehex-ui-motion-${token}`];
            return (
              <div key={token} className="grid grid-cols-[7rem_1fr_4rem] items-center gap-ui-2 type-body-small">
                <dt>{label}</dt>
                <dd className="flex items-center justify-end gap-ui-2 col-span-2">
                  <span aria-hidden="true" className="flex-1">
                    <span className="block h-2 rounded-pill bg-ink-brand" style={{ width: `${parseFloat(duration) / 2.4}%` }} />
                  </span>
                  <span className="w-14 text-right type-action-small tabular-nums text-ink-brand">{duration}</span>
                </dd>
              </div>
            );
          })}
        </dl>
        <div className="settlehex-ui-inset space-y-ui-2 p-ui-4">
          <h3 className="type-action">Reduced motion</h3>
          <Note>Keep the change of state, the outcome and the turn cue. The phone log fades in place. A player can still drag it. Seeking a replay goes straight to the chosen event.</Note>
        </div>
        <Note>These examples follow your device preference. Timing comes from the shared theme.</Note>
      </Panel>
    </div>
  );
}

const inks = [
  ["Primary", "text-primary"], ["Secondary", "text-secondary"], ["Brand", "text-brand"],
  ["Link", "text-link"], ["Positive", "text-positive"], ["Danger", "text-danger"],
];

function Foundations({ show }) {
  return (
    <div className={styles.grid}>
      <div className="grid gap-ui-5">
        <Panel title="Type" bodyClassName="space-y-ui-3">
          <div className="type-page">HarbourFox’s lobby</div>
          <div className="type-title">Finding a table</div>
          <div className="type-section">Recent games</div>
          <div className="type-action">Join duel</div>
          <div className="type-body">Leave your bot game to join?</div>
          <div className="type-caption text-ink-secondary">Turn 47 · 1v1</div>
          <Note>Use Outfit for the interface and reserve the display face for the SettleHex wordmark. Write the action as a verb. Say what changes, then stop.</Note>
        </Panel>
        <Panel title="Ink" bodyClassName="grid grid-cols-2 gap-ui-4 sm:grid-cols-3">
          {inks.map(([name, key]) => (
            <div key={key} className="flex items-center gap-ui-2">
              <span className={`h-9 w-9 shrink-0 rounded-small ${styles.ink}`} style={{ "--settlehex-example-ink": `var(--settlehex-ui-${key})` }} />
              <div className="min-w-0"><div className="type-action-small">{name}</div><Note>{colours[key]}</Note></div>
            </div>
          ))}
        </Panel>
      </div>
      <div className="grid gap-ui-5">
        <div className="settlehex-ui-hud space-y-ui-2 p-ui-5">
          <h2 className="type-section">Table glass</h2>
          <p className="type-body-small">The board stays visible behind tools and the log. Keep text legible over sea, wheat and forest.</p>
          <div className="flex flex-wrap gap-ui-2"><Button variant="utility" onClick={() => show("settings")}>Game settings</Button></div>
        </div>
        <Panel title="Page glass" bodyClassName="space-y-ui-4">
          <Note>A denser surface holds longer reading and form fields. Group related controls in a quiet inset.</Note>
          <dl className="settlehex-ui-inset grid gap-ui-2 p-ui-3">
            {Object.entries(radii).map(([name, radius]) => (
              <div key={name} className="flex items-center gap-ui-3">
                <dt className="flex flex-1 items-center gap-ui-3 type-action-small capitalize">
                  <span className={`h-12 w-20 bg-surface-selected ${styles.shape}`} style={{ "--settlehex-example-radius": `var(--settlehex-ui-radius-${name})` }} />{name}
                </dt>
                <dd className="type-body-small tabular-nums text-ink-secondary">{radius}</dd>
              </div>
            ))}
          </dl>
          <Note>A floating status message already has depth. Use a quiet action inside it so the message and its button read as one object.</Note>
        </Panel>
      </div>
    </div>
  );
}

function Compare() {
  const white = getPlayerColorOption("white");
  return (
    <div className="space-y-ui-5">
      <Panel title="White on lime" bodyClassName="space-y-ui-4">
        <Note>Try a press and read the smaller hint. The soft shadow defines the letters, though white and lime still have low contrast.</Note>
        {[[styles.original, "Original"], ["", "Soft edge · in use"], [styles.stroke, "Fine stroke"]].map(([style, title]) => (
          <section key={title} className={style}>
            <h3 className="mb-ui-1 type-action-small">{title}</h3>
            <div style={{ background: SETTLEHEX_TABLE_BACKGROUND }} className="rounded-control px-ui-3 py-ui-1.5">
              <PlayDock />
            </div>
          </section>
        ))}
      </Panel>
      <div className="grid gap-ui-3 sm:grid-cols-2 lg:grid-cols-4">
        {[[styles.original, "Original"], [styles.first, "First trial"], ["", "Lighter ink · in use"], [styles.stroke, "Ivory with stroke"]].map(([style, title]) =>
          <section className={`settlehex-ui-hud space-y-ui-2 p-ui-4 ${style}`} key={title}>
            <h3 className="type-action">{title}</h3>
            <div className="type-body-small">
              <FeedTokenRow token={{ ...demoProfile, color: white.id, kind: "player" }} /> bought a dev card
            </div>
            <div className="flex items-center gap-ui-2 rounded-small bg-surface-selected p-ui-1 type-body-small">
              <ProfileAvatar emoji={demoProfile.emoji} color="white" size="row" />
              <FeedTokenRow token={{ name: demoProfile.name, color: white.id, kind: "player" }} /> wins
            </div>
          </section>
        )}
      </div>
      <div className="settlehex-ui-pane p-ui-4">
        <Note>White stays available. Lighter ink changes only the name in the feed. Pick white in Controls to see it at full size on a moving selection.</Note>
      </div>
    </div>
  );
}

// All requests resolve locally. Closing a dialog invalidates any outstanding
// preview request so its completion cannot close the next dialog.
export function ClarityLibrary({ children, review }) {
  const [tab, setTab] = useState("Controls");
  const [player, setPlayer] = useState(demoProfile);
  const [popup, setPopup] = useState(null);
  const [muted, setMuted] = useState(false);
  const [resourceDisplay, setResourceDisplay] = useState("icons");
  const [fail, setFail] = useState(false);
  const [enabled, setEnabled] = useState(false);
  const [pending, setPending] = useState(null);
  const [error, setError] = useState(null);
  const request = React.useRef(0);
  const show = next => {
    request.current += 1;
    setError(null);
    setPending(null);
    setPopup(next);
  };
  const close = () => show(null);

  const tryAction = async (action, success) => {
    const id = ++request.current;
    setPending(action);
    setError(null);
    await delay();
    if (request.current !== id) return;
    setPending(null);
    if (fail) {
      setFail(false);
      setError(action);
    } else {
      success();
    }
  };
  const previewAuth = async () => {
    const id = request.current;
    await delay();
    if (id === request.current) close();
  };
  const alerts = {
    display: getMatchAlertDisplayState({ configured: true, capability: { supported: true },
      preference: { state: enabled ? "active" : "off" }, hasSubscription: enabled }),
    loading: pending === "alerts",
    error: error === "alerts" ? "Couldn’t update alerts. Try again." : "",
    onAction: () => tryAction("alerts", () => setEnabled(!enabled)),
  };
  const tabs = review ? [...sections, "Review"] : sections;
  return (
    <div style={{ background: SETTLEHEX_TABLE_BACKGROUND }} className="min-h-screen text-ink-primary">
      <main className="mx-auto max-w-6xl space-y-ui-5 px-ui-3 py-ui-6 sm:px-ui-6 md:py-ui-8">
        <header className="flex flex-wrap items-center justify-between gap-ui-3">
          <div className="flex flex-wrap items-center gap-x-ui-4 gap-y-ui-2">
            <div className="settlehex-ui-site-brand"><BrandWordmark /></div>
            <h1 className="type-title text-ink-brand">Component library</h1>
          </div>
          <span className="type-action-small text-ink-brand">Clarity · Local preview</span>
        </header>
        <Tabs value={tab} onValueChange={setTab}>
          <div className="settlehex-ui-pane mb-ui-5 p-ui-1.5">
            <TabsList className={styles.navigation} label="Component library" options={tabs.map(value => ({ value, label: value }))} />
          </div>
          <TabsPanel value="Controls">
            <Controls {...{ show, player, setPlayer, resourceDisplay, setResourceDisplay }} />
          </TabsPanel>
          <TabsPanel value="Feedback"><Feedback {...{ show, player, alerts, fail, setFail }} /></TabsPanel>
          <TabsPanel value="Motion"><Motion {...{ show, resourceDisplay, setResourceDisplay }} /></TabsPanel>
          <TabsPanel value="Foundations"><Foundations show={show} /></TabsPanel>
          <TabsPanel value="Compare"><Compare /></TabsPanel>
          {review && <TabsPanel value="Review">{review}</TabsPanel>}
        </Tabs>
        {children}
        <IdentityModal open={popup === "profile"} initialName={player.name} initialEmoji={player.emoji}
          initialColor={player.color} onSubmit={next => { setPlayer(next); close(); }} onClose={close} />
        <GameSettingsDialog open={popup === "settings"} onOpenChange={open => !open && close()}
          themeId="emoji" isMuted={muted} onToggleMute={() => setMuted(!muted)}
          resourceDisplay={resourceDisplay} onResourceDisplayChange={setResourceDisplay} />
        <AccountEntryModal open={popup === "login"} ranked authOptions={login}
          onSendCode={delay} onVerifyCode={previewAuth} onSignInProvider={previewAuth} onClose={close} />
        <SearchingModal searchState={popup === "search" ? searching : null} playerColor={player.color}
          searchElapsedSeconds={15} onCancel={close} matchAlertDisplay={alerts.display}
          matchAlertLoading={alerts.loading} matchAlertError={alerts.error} onMatchAlertAction={alerts.onAction} />
        <ResignConfirmDialog open={popup === "resign"} onOpenChange={open => !open && close()} />
        <IdlePromptModal open={popup === "idle"} remainingMs={42000} isSubmitting={pending === "idle"}
          error={error === "idle" && "Couldn’t reach the game. Try again."}
          onAcknowledge={() => tryAction("idle", close)} />
        <MatchAlertPrompt
          alert={popup === "duel" ? { status: "open", seekerName: player.name, seekerAvatar: player } : null}
          currentGame={{ opponentType: "bot" }}
          state={pending === "duel" ? "joining" : error === "duel" ? "error" : "confirm"}
          close={close} handleJoin={() => tryAction("duel", close)} keepLooking={() => show("search")} />
      </main>
    </div>
  );
}
