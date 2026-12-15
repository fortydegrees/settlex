"use client";

import { Fragment, useContext, useEffect, useState, useSyncExternalStore } from "react";
import {
  AdjustmentsHorizontalIcon, ArrowLeftStartOnRectangleIcon, ArrowsRightLeftIcon, CheckCircleIcon,
  ClockIcon, CubeIcon, GlobeAltIcon, HandRaisedIcon, InformationCircleIcon, LockClosedIcon,
  MapIcon, PaintBrushIcon, Squares2X2Icon, TrophyIcon, UserMinusIcon, UserPlusIcon, XCircleIcon,
} from "@heroicons/react/20/solid";
import { Button } from "../../../ui/Button";
import { InlineNotice } from "../../../ui/InlineNotice";
import { cn } from "../../../ui/cn";
import { FeedTokenRow } from "../../game/feed/FeedTokenRow";
import { ChatPanel } from "../../game/feed/ChatPanel";
import { ChatMuteContext } from "../../game/feed/PlayerChatMenu";
import { LOBBY_SETTING_KEYS } from "../../../../lib/shared/lobbySettings";
import { createLobbyChatOutbox, visibleLobbyChat } from "./lobbyChatOutbox";

const settingChanges = new Set([...LOBBY_SETTING_KEYS, "rules", "public", "private"]);

const activityIcons = {
  join: UserPlusIcon, leave: ArrowLeftStartOnRectangleIcon, kick: UserMinusIcon,
  ready: CheckCircleIcon, unready: XCircleIcon, waiting: HandRaisedIcon,
  public: GlobeAltIcon, private: LockClosedIcon, colour: PaintBrushIcon,
  board: MapIcon, dice: CubeIcon, timer: ClockIcon, victoryPoints: TrophyIcon,
  discardLimit: Squares2X2Icon, firstPlayer: ArrowsRightLeftIcon, rules: AdjustmentsHorizontalIcon,
};

export function LobbyChat({ account, ...props }) {
  const accountId = account?.id ?? null;
  const [viewer, setViewer] = useState({ accountId, generation: 0 });
  if (viewer.accountId !== accountId) {
    // Initial guest provisioning belongs to the same composer. Signing out or
    // switching an established account clears its draft, failures and retries.
    setViewer({ accountId, generation: viewer.generation + (viewer.accountId ? 1 : 0) });
  }
  return <LobbyChatFeed key={viewer.generation} account={account} {...props} />;
}

function LobbyChatFeed({ lobby, account, onSend, composerDisabled, onKick }) {
  const [outbox] = useState(createLobbyChatOutbox);
  const outgoing = useSyncExternalStore(outbox.subscribe, outbox.getSnapshot, outbox.getSnapshot);
  const messages = visibleLobbyChat(lobby.messages ?? [], outgoing);
  useEffect(() => outbox.reconcile(lobby.messages ?? []), [outbox, lobby.messages, outgoing]);
  // Use the sender's name, emoji and colour at the time of each message,
  // including after a player changes colour or leaves the room.
  const chatMessages = messages.map(({ id, text, kind }) => ({ id, sender: id, payload: text, kind }));
  const playerMap = Object.fromEntries(messages.map((entry) => [entry.id, entry]));

  const chat = useContext(ChatMuteContext);
  // Keep the host action reachable when a spectator's messages collapse into one row.
  const latestKickRow = new Map();
  for (const entry of messages) {
    if (!entry.kickKey) continue;
    if (chat?.muted.has(entry.chatKey) && latestKickRow.has(entry.kickKey)) continue;
    latestKickRow.set(entry.kickKey, entry.id);
  }
  const renderEntry = (id, content) => {
    const entry = playerMap[id];
    if (!entry) return content;
    if (entry.isYou && entry.requestId) {
      const unknown = entry.status === "unknown";
      return <>
        {content}
        <InlineNotice role="status"
          className={cn("flex items-center gap-ui-1 type-caption", unknown ? "text-ink-secondary" : "text-ink-danger")}
          actions={unknown ? (
            <Button type="button" size="sm" variant="ghost" onClick={() => outbox.dismiss(entry.requestId)}>Dismiss</Button>
          ) : (
            <Button type="button" size="sm" variant="ghost" title={entry.error}
              disabled={lobby.starting || !onSend} onClick={() => outbox.retry(entry.requestId)}>Retry</Button>
          )}>
          {unknown ? "Delivery unknown. Too old to retry." : entry.status === "failed" && "Couldn’t confirm delivery."}
        </InlineNotice>
      </>;
    }
    const Icon = entry.kind === "activity" ? activityIcons[entry.event] ?? InformationCircleIcon : null;
    const canKick = entry.kickKey && latestKickRow.get(entry.kickKey) === id;
    if (!Icon && !canKick) return content;
    const ActivityText = Icon && settingChanges.has(entry.event) ? "i" : Fragment;
    const isJoinOrLeave = entry.kind === "activity" && (entry.event === "join" || entry.event === "leave");
    return <div className="flex items-start gap-ui-2">
      {Icon && <Icon aria-hidden="true" className="mt-ui-0.5 h-4 w-4 shrink-0 text-ink-muted" />}
      <span className={cn("min-w-0", Icon && "text-ink-secondary", isJoinOrLeave && "type-action-small")}>
        {entry.parts?.map((part, index) => typeof part === "string"
          ? <ActivityText key={index}>{part}</ActivityText>
          : <FeedTokenRow key={index} token={{ kind: "player", name: part.name, color: part.color }} />) ?? <ActivityText>{content}</ActivityText>}
        {canKick && <Button variant="ghost" size="sm" aria-label={`Remove ${entry.kickName} from lobby`}
          onClick={() => onKick(entry.kickKey, entry.kickName, true)}>Remove</Button>}
      </span>
    </div>;
  };
  const send = (text) => {
    const seat = lobby.seats?.find((entry) => entry.isYou);
    outbox.send(text, {
      name: seat?.name ?? account?.currentUsername ?? "You",
      color: seat?.color ?? account?.avatarColor,
      emoji: seat?.emoji ?? account?.avatarEmoji,
    }, onSend, lobby.messages?.at(-1)?.id);
  };
  return (
    <ChatPanel playerID="self" themeId="classic" chatMessages={chatMessages} playerMap={playerMap}
      showPlayerMenuHeader
      composerDisabled={composerDisabled}
      sendChatMessage={lobby.starting || !onSend ? undefined : send}
      renderEntry={renderEntry}
      rootClassName="w-full min-w-0 xl:absolute xl:inset-0"
      panelClassName="settlehex-ui-pane flex h-64 flex-col overflow-hidden rounded-panel xl:h-full"
    />
  );
}
