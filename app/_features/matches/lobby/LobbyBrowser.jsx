"use client";

import Link from "next/link";
import { Banner } from "../../../ui/Banner";
import { Button } from "../../../ui/Button";
import { Input } from "../../../ui/Input";
import { Panel } from "../../../ui/Panel";
import { SegmentedControl } from "../../../ui/SegmentedControl";
import { Switch } from "../../../ui/Switch";
import { SETTLEHEX_TABLE_BACKGROUND } from "../../theme/backgrounds";
import { getPlayerColorOption } from "../../theme/playerColors";
import {
  LOBBY_PRESET_CHOICES,
  LOBBY_TIMER_CHOICES,
  describeLobbyPreset,
} from "./lobbyPresentation";

function MiniAvatar({ player }) {
  return (
    <span
      aria-hidden="true"
      className={`flex h-ui-8 w-ui-8 shrink-0 items-center justify-center rounded-pill type-label bg-gradient-to-t ${getPlayerColorOption(player?.color).gradient}`}
    >
      {player?.emoji || player?.name?.slice(0, 1) || "?"}
    </span>
  );
}

const timerLabel = (timer) => LOBBY_TIMER_CHOICES.find((choice) => choice.value === timer)?.label ?? "Standard";

export const describeListedLobby = (lobby) =>
  `${describeLobbyPreset(lobby.preset, lobby.basePreset)} · ${lobby.settings?.victoryPoints} points · ${timerLabel(lobby.settings?.timer)} timer`;

function LobbyRow({ lobby, kind, onOpen }) {
  const players = lobby.players ?? [];
  const title = kind === "live" ? players.map((player) => player.name).join(" vs ") : `${lobby.hostName ?? "Someone"}'s game`;
  const detail = kind === "live"
    ? describeListedLobby(lobby)
    : `${players.length}/${lobby.seatCount} players · ${describeListedLobby(lobby)}`;
  return (
    <li className="settlehex-ui-inset flex min-w-0 items-center gap-ui-3 px-ui-3 py-ui-3">
      <div className="flex shrink-0 -space-x-ui-2">
        {(kind === "live" ? players : players.slice(0, 1)).map((player, index) => <MiniAvatar key={`${player.name}-${index}`} player={player} />)}
      </div>
      <div className="min-w-0 flex-1">
        <div className="truncate type-action text-ink-primary">{title}</div>
        <div className="truncate type-caption text-ink-secondary">{detail}</div>
      </div>
      <Button type="button" size="sm" variant={kind === "live" ? "secondary" : "primary"} onClick={() => onOpen(lobby, kind)}
        aria-label={`${kind === "live" ? "Watch" : "Join"} ${title}`}>
        {kind === "live" ? "Watch" : "Join"}
      </Button>
    </li>
  );
}

function LobbyList({ title, kind, lobbies, loaded, empty, onOpen }) {
  const headingId = `lobby-list-${kind}`;
  return (
    <section aria-labelledby={headingId} className="grid gap-ui-3">
      <h2 id={headingId} className="settlehex-ui-heading">{title}</h2>
      {!loaded ? (
        <div className="h-ui-16 animate-pulse rounded-small bg-surface-hover motion-reduce:animate-none" />
      ) : lobbies.length === 0 ? (
        <p className="settlehex-ui-inset px-ui-4 py-ui-4 type-body-small text-ink-secondary">{empty}</p>
      ) : (
        <ul className="grid gap-ui-2">
          {lobbies.map((lobby) => <LobbyRow key={lobby.id} lobby={lobby} kind={kind} onOpen={onOpen} />)}
        </ul>
      )}
    </section>
  );
}

export function LobbyBrowser({
  account,
  username,
  onUsernameChange,
  isPrivate,
  onPrivateChange,
  presetId,
  onPresetChange,
  createPending,
  onCreate,
  lists,
  listsLoaded,
  error,
  onOpenLobby,
}) {
  return (
    <div className="min-h-screen text-ink-primary" style={{ background: SETTLEHEX_TABLE_BACKGROUND }}>
      <main className="mx-auto grid w-full max-w-5xl gap-ui-6 px-ui-4 py-ui-8">
        <header className="flex flex-wrap items-end justify-between gap-ui-3">
          <div>
            <Link href="/" className="settlehex-ui-focus settlehex-ui-link settlehex-ui-link-underlined type-label text-ink-link">
              Home
            </Link>
            <h1 className="mt-ui-2 type-page text-ink-primary">Lobbies</h1>
          </div>
        </header>

        <Banner show={Boolean(error)} variant="danger" title="Lobby error" body={error} />

        <div className="grid items-start gap-ui-6 md:grid-cols-[minmax(0,22rem)_minmax(0,1fr)]">
          <Panel title="Create a lobby" className="order-last md:order-first" bodyClassName="p-ui-5">
            <form className="grid gap-ui-5" onSubmit={onCreate}>
              {account ? null : (
                <label className="grid gap-ui-2 type-label text-ink-secondary">
                  Username
                  <Input
                    value={username}
                    onChange={(event) => onUsernameChange(event.target.value)}
                    placeholder="Player"
                    autoComplete="nickname"
                    maxLength={28}
                    pattern="[A-Za-z0-9_]+"
                    title="Use English letters, numbers, and underscores only."
                    required
                  />
                </label>
              )}
              <div className="grid gap-ui-2">
                <span className="type-label text-ink-secondary">Rules</span>
                <SegmentedControl
                  label="Rules"
                  options={LOBBY_PRESET_CHOICES}
                  value={presetId}
                  onValueChange={onPresetChange}
                />
                <p className="type-caption text-ink-secondary">
                  {LOBBY_PRESET_CHOICES.find((choice) => choice.value === presetId)?.description}{" "}
                  You can change every rule in the lobby.
                </p>
              </div>
              <div className="grid gap-ui-2">
                <Switch checked={isPrivate} onCheckedChange={onPrivateChange}>Private</Switch>
                <p className="type-caption text-ink-secondary">
                  {isPrivate
                    ? "Only people with the link can join or watch."
                    : "Listed below for anyone to join, and to watch once it starts."}
                </p>
              </div>
              <Button type="submit" size="lg" pending={createPending} pendingLabel="Creating…"
                disabled={createPending || (!account && !username.trim())}>
                Create lobby
              </Button>
            </form>
          </Panel>

          <Panel bodyClassName="grid gap-ui-6 p-ui-5">
            <LobbyList
              title="Open lobbies"
              kind="open"
              lobbies={lists.open}
              loaded={listsLoaded}
              empty="No open lobbies right now. Create one and it will show here."
              onOpen={onOpenLobby}
            />
            <LobbyList
              title="Live games"
              kind="live"
              lobbies={lists.live}
              loaded={listsLoaded}
              empty="No public games are being played right now."
              onOpen={onOpenLobby}
            />
          </Panel>
        </div>
      </main>
    </div>
  );
}
