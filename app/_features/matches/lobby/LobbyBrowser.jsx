"use client";

import { PlusIcon } from "@heroicons/react/20/solid";
import { Banner } from "../../../ui/Banner";
import { Button } from "../../../ui/Button";
import { Presence } from "../../../ui/Presence";
import { DataList } from "../../../ui/DataList";
import { PageFrame, PageHeader, PageSection } from "../../../ui/PageFrame";
import { PageState } from "../../../ui/PageState";
import { PlayerAvatarEmoji } from "../../account/PlayerAvatarEmoji";
import { getPlayerColorOption } from "../../theme/playerColors";
import { LOBBY_TIMER_CHOICES, describeLobbyPreset } from "./lobbyPresentation";

function Avatar({ player }) {
  return (
    <span
      aria-hidden="true"
      className={`settlehex-ui-avatar grid h-8 w-8 shrink-0 place-items-center rounded-pill bg-gradient-to-br ${getPlayerColorOption(player?.color).gradient}`}
    >
      <PlayerAvatarEmoji emoji={player?.emoji || player?.name?.slice(0, 1) || "?"} />
    </span>
  );
}

function Avatars({ players }) {
  return (
    <span className="flex shrink-0 -space-x-ui-2">
      {players.map((player, index) => <Avatar key={`${player.name}-${index}`} player={player} />)}
    </span>
  );
}

const nameCell = (label) => <span className="min-w-0 truncate type-action-small text-ink-primary">{label}</span>;

const timerLabel = (timer) => LOBBY_TIMER_CHOICES.find((choice) => choice.value === timer)?.label ?? "Standard";

const hostLabel = (lobby) => lobby.hostName ?? lobby.players?.[0]?.name ?? "Someone";
const matchLabel = (lobby) => (lobby.players ?? []).map((player) => player.name).join(" vs ");

// Shared rule columns: on phones they fold into a caption under the players.
const ruleColumns = [
  { key: "rules", header: "Rules", width: "minmax(0, 1.2fr)", phone: "meta", render: (lobby) => describeLobbyPreset(lobby.preset, lobby.basePreset) },
  { key: "points", header: "Points", width: "4.5rem", numeric: true, phone: "meta", render: (lobby) => lobby.settings?.victoryPoints, metaRender: (lobby) => `${lobby.settings?.victoryPoints} points` },
  { key: "timer", header: "Timer", width: "6rem", phone: "meta", render: (lobby) => timerLabel(lobby.settings?.timer), metaRender: (lobby) => `${timerLabel(lobby.settings?.timer)} timer` },
];

const actionColumn = (verb, labelFor, onOpen, kind) => ({
  key: "action",
  header: <span className="sr-only">Action</span>,
  width: "5.5rem",
  align: "end",
  render: (lobby) => (
    <Button type="button" size="sm" variant={kind === "open" ? "primary" : "secondary"}
      aria-label={`${verb} ${labelFor(lobby)}`} onClick={() => onOpen(lobby, kind)}>
      {verb}
    </Button>
  ),
});

function OpenLobbyButton({ pending, disabled, onCreate, size = "md" }) {
  return (
    <Button type="button" variant="primary" size={size} disabled={disabled || pending} onClick={onCreate}>
      <PlusIcon className="h-5 w-5" aria-hidden="true" />
      Open a lobby
    </Button>
  );
}

// /lobbies on the page kit: open lobbies to join, live public games to watch,
// and one action to open your own. Rules, privacy and everything else are set
// inside the lobby, so opening one asks nothing up front.
export function LobbyBrowser({
  lists,
  listsLoaded,
  leaving = false,
  listError = "",
  retrying = false,
  createPending = false,
  createError = "",
  onCreate,
  onRetry,
  onOpenLobby,
  accountControl = null,
}) {
  const mine = lists.mine ?? [];
  const createDisabled = leaving || !listsLoaded || mine.length > 0;
  const failed = Boolean(listError) && !listsLoaded;
  const lobbyColumns = [
    { key: "host", header: "Host", primary: true, lead: (lobby) => <Avatars players={(lobby.players ?? []).slice(0, 1)} />, render: (lobby) => nameCell(hostLabel(lobby)) },
    ...ruleColumns,
  ];
  const openColumns = [...lobbyColumns, actionColumn("Join", (lobby) => `${hostLabel(lobby)}’s lobby`, onOpenLobby, "open")];
  const ownColumns = [...lobbyColumns, actionColumn("Return", (lobby) => `to ${hostLabel(lobby)}’s lobby`, onOpenLobby, "open")];
  const liveColumns = [
    { key: "players", header: "Players", primary: true, lead: (lobby) => <Avatars players={lobby.players ?? []} />, render: (lobby) => nameCell(matchLabel(lobby)) },
    ...ruleColumns,
    actionColumn("Watch", matchLabel, onOpenLobby, "live"),
  ];

  return (
    <PageFrame currentPath="/lobbies" account={accountControl}>
      <PageHeader
        title="Lobbies"
        description="Join a waiting player, watch a live game, or open a lobby and set the rules yourself."
        actions={<OpenLobbyButton pending={createPending} disabled={createDisabled} onCreate={onCreate} />}
      />

      <Banner show={Boolean(createError)} variant="danger" title="Couldn't open a lobby" body={createError} />
      <Banner show={Boolean(listError) && !failed} variant="danger" title="Lobbies didn't refresh" body={listError} />

      <div>
        <Presence key={String(listsLoaded)} show={mine.length > 0} collapse appear={false}>
          <div className="pb-ui-6">
            <PageSection flush title={mine.length === 1 ? "Your lobby" : "Your lobbies"}>
              <DataList live label="Your lobbies" columns={ownColumns} rows={mine} />
            </PageSection>
          </div>
        </Presence>

        <PageSection flush title="Waiting for an opponent"
          description={listsLoaded ? `${lists.open.length} open` : null}>
          {failed ? (
            <PageState variant="error" title="Lobbies didn't load" onRetry={onRetry} retrying={retrying} />
          ) : (
            <DataList live={listsLoaded}
              label="Open lobbies"
              columns={openColumns}
              rows={lists.open}
              loading={!listsLoaded}
              skeletonRows={3}
              empty={
                <PageState
                  title={mine.length ? "No other open lobbies" : "No open lobbies right now"}
                  body={mine.length ? undefined : "Open one and it shows here for anyone to join. You can make it private inside."}
                  actions={!mine.length && <OpenLobbyButton size="sm" pending={createPending} disabled={createDisabled} onCreate={onCreate} />}
                />
              }
            />
          )}
        </PageSection>
      </div>

      {failed ? null : (
        <PageSection flush title="Live games" description="Public games being played now. Anyone can watch.">
          <DataList live={listsLoaded}
            label="Live games"
            columns={liveColumns}
            rows={lists.live}
            loading={!listsLoaded}
            skeletonRows={2}
            empty={<PageState title="No public games right now" body="Games from public lobbies show here while they're played." />}
          />
        </PageSection>
      )}
    </PageFrame>
  );
}
