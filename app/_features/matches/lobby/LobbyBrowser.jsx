"use client";

import { PlusIcon } from "@heroicons/react/20/solid";
import { MatchSettlements } from "../../home/MatchDeparture";
import { Banner } from "../../../ui/Banner";
import { Button } from "../../../ui/Button";
import { Presence } from "../../../ui/Presence";
import { DataList } from "../../../ui/DataList";
import { PageFrame, PageHeader, PageSection } from "../../../ui/PageFrame";
import { PageState } from "../../../ui/PageState";
import { PlayerAvatarEmoji } from "../../account/PlayerAvatarEmoji";
import { getPlayerColorOption } from "../../theme/playerColors";
import { LOBBY_TIMER_CHOICES, describeLobbyPreset } from "./lobbyPresentation";

export function EmptyLobbyList() {
  return <PageState headingLevel={2} artwork={<MatchSettlements waiting />} title="No open lobbies yet" />;
}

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

function CreateLobbyButton({ pending, disabled, onCreate }) {
  return (
    <Button type="button" variant="primary" size="md" disabled={disabled || pending} onClick={onCreate}>
      <PlusIcon className="h-5 w-5" aria-hidden="true" />
      Create lobby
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
  createError,
  onDismissError,
  removalNotice,
  onDismissNotice,
  onCreate,
  onRetry,
  onOpenLobby,
  accountControl = null,
}) {
  const mine = lists.mine ?? [];
  const mineIds = new Set(mine.map((room) => room.id));
  const rooms = [...mine, ...lists.open.filter((room) => !mineIds.has(room.id))];
  const createDisabled = leaving || !listsLoaded || mine.length > 0;
  const failed = Boolean(listError) && !listsLoaded;
  const lobbyColumns = [
    { key: "host", header: "Host", primary: true, lead: (lobby) => <Avatars players={(lobby.players ?? []).slice(0, 1)} />, render: (lobby) => nameCell(hostLabel(lobby)) },
    ...ruleColumns,
  ];
  const liveColumns = [
    { key: "players", header: "Players", primary: true, lead: (lobby) => <Avatars players={lobby.players ?? []} />, render: (lobby) => nameCell(matchLabel(lobby)) },
    ...ruleColumns,
  ];

  return (
    <PageFrame currentPath="/lobbies" account={accountControl}>
      <PageHeader
        title="Lobbies"
        actions={<CreateLobbyButton pending={createPending} disabled={createDisabled} onCreate={onCreate} />}
      />

      <Banner show={Boolean(createError) && mine.length === 0} variant="danger" title={createError}
        onDismiss={onDismissError} onRetry={createDisabled ? undefined : onCreate} retrying={createPending} />
      <Banner show={Boolean(removalNotice)}
        title={removalNotice === "final-kick" ? "You can’t rejoin this lobby." : "Removed from the lobby"}
        onDismiss={onDismissNotice} />
      <Banner show={Boolean(listError) && !failed} variant="danger" title="Lobbies didn't refresh" body={listError} />

      <PageSection flush title={listsLoaded && !rooms.length ? null : "Open lobbies"}>
        {failed ? (
          <PageState variant="error" title="Lobbies didn’t load" body={listError} onRetry={onRetry} retrying={retrying} />
        ) : (
          <DataList live={listsLoaded}
            label="Open lobbies"
            columns={lobbyColumns}
            rows={rooms}
            rowHref={(room) => room.lobbyUrl}
            rowLabel={(room) => `${mineIds.has(room.id) ? "Return to" : "Join"} ${hostLabel(room)}’s lobby`}
            onRowActivate={(room) => onOpenLobby(room, mineIds.has(room.id) ? "mine" : "open")}
            rowCurrent={(room) => mineIds.has(room.id)}
            currentTag="Your lobby"
            loading={!listsLoaded}
            skeletonRows={3}
            empty={<EmptyLobbyList />}
          />
        )}
      </PageSection>

      <Presence show={lists.live.length > 0 && !failed} collapse appear={false}>
        <PageSection flush title="Live games">
          <DataList live label="Live games" columns={liveColumns} rows={lists.live}
            rowHref={(room) => room.gameMatchID ? `/g/${room.gameMatchID}` : room.lobbyUrl}
            rowLabel={(room) => `Watch ${matchLabel(room)}`} />
        </PageSection>
      </Presence>
    </PageFrame>
  );
}
