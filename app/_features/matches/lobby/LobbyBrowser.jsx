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
import { LOBBY_BOARD_CHOICES, describeLobbyBoard } from "./lobbyPresentation";

function MiniAvatar({ seat }) {
  return (
    <span
      aria-hidden="true"
      className={`flex h-ui-8 w-ui-8 shrink-0 items-center justify-center rounded-pill type-label bg-gradient-to-t ${getPlayerColorOption(seat?.avatar?.color).gradient}`}
    >
      {seat?.avatar?.emoji || seat?.name?.slice(0, 1) || "?"}
    </span>
  );
}

function LobbyRow({ lobby, kind, onOpen }) {
  const seated = lobby.seats.filter((seat) => seat.occupied);
  const host = lobby.seats.find((seat) => seat.isHost) ?? seated[0];
  const title = kind === "live" ? seated.map((seat) => seat.name).join(" vs ") : `${host?.name ?? "Someone"}'s game`;
  const detail = kind === "live"
    ? `1v1 Duel · ${describeLobbyBoard(lobby.boardSourceId)} board`
    : `${seated.length}/${lobby.seats.length} players · ${describeLobbyBoard(lobby.boardSourceId)} board`;
  return (
    <li className="settlehex-ui-inset flex min-w-0 items-center gap-ui-3 px-ui-3 py-ui-3">
      <div className="flex shrink-0 -space-x-ui-2">
        {(kind === "live" ? seated : [host]).map((seat) => <MiniAvatar key={seat?.id} seat={seat} />)}
      </div>
      <div className="min-w-0 flex-1">
        <div className="truncate type-action text-ink-primary">{title}</div>
        <div className="truncate type-caption text-ink-secondary">{detail}</div>
      </div>
      <Button type="button" size="sm" variant={kind === "live" ? "secondary" : "primary"} onClick={() => onOpen(lobby.matchID)}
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
          {lobbies.map((lobby) => <LobbyRow key={lobby.matchID} lobby={lobby} kind={kind} onOpen={onOpen} />)}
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
  boardSourceId,
  onBoardChange,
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
                <span className="type-label text-ink-secondary">Game</span>
                <p className="settlehex-ui-inset px-ui-3 py-ui-2 type-body-small text-ink-primary">1v1 Duel · standard turn timer</p>
              </div>
              <div className="grid gap-ui-2">
                <span className="type-label text-ink-secondary">Board</span>
                <SegmentedControl
                  label="Board"
                  options={LOBBY_BOARD_CHOICES}
                  value={boardSourceId}
                  onValueChange={onBoardChange}
                />
                <p className="type-caption text-ink-secondary">
                  {LOBBY_BOARD_CHOICES.find((choice) => choice.value === boardSourceId)?.description}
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
