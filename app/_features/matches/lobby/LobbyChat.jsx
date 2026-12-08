"use client";

import { Fragment, useRef } from "react";
import {
  AdjustmentsHorizontalIcon, ArrowLeftStartOnRectangleIcon, ArrowsRightLeftIcon, CheckCircleIcon,
  ClockIcon, CubeIcon, GlobeAltIcon, HandRaisedIcon, InformationCircleIcon, LockClosedIcon,
  MapIcon, PaintBrushIcon, Squares2X2Icon, TrophyIcon, UserMinusIcon, UserPlusIcon, XCircleIcon,
} from "@heroicons/react/20/solid";
import { Button } from "../../../ui/Button";
import { cn } from "../../../ui/cn";
import { FeedTokenRow } from "../../game/feed/FeedTokenRow";
import { ChatPanel } from "../../game/feed/ChatPanel";
import { LOBBY_SETTING_KEYS } from "../../../../lib/shared/lobbySettings";

const settingChanges = new Set([...LOBBY_SETTING_KEYS, "rules", "public", "private"]);

const activityIcons = {
  join: UserPlusIcon, leave: ArrowLeftStartOnRectangleIcon, kick: UserMinusIcon,
  ready: CheckCircleIcon, unready: XCircleIcon, waiting: HandRaisedIcon,
  public: GlobeAltIcon, private: LockClosedIcon, colour: PaintBrushIcon,
  board: MapIcon, dice: CubeIcon, timer: ClockIcon, victoryPoints: TrophyIcon,
  discardLimit: Squares2X2Icon, firstPlayer: ArrowsRightLeftIcon, rules: AdjustmentsHorizontalIcon,
};

export function LobbyChat({ lobby, onSend, onKick }) {
  const attempt = useRef(null);
  const messages = lobby.messages ?? [];
  // Use the sender's name, emoji and colour at the time of each message,
  // including after a player changes colour or leaves the room.
  const chatMessages = messages.map(({ id, text, kind }) => ({ id, sender: id, payload: text, kind }));
  const playerMap = Object.fromEntries(messages.map((entry) => [entry.id, entry]));

  const latestKickRow = new Map(messages.filter((entry) => entry.kickKey).map((entry) => [entry.kickKey, entry.id]));
  const renderEntry = (id, content) => {
    const entry = playerMap[id];
    if (!entry) return content;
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
        {canKick && <Button variant="ghost" size="sm" aria-label={`Kick ${entry.kickName}`}
          onClick={() => onKick(entry.kickKey, entry.kickName, true)}>Kick</Button>}
      </span>
    </div>;
  };
  const send = async (text) => {
    if (attempt.current?.text !== text) attempt.current = { text, requestId: crypto.randomUUID() };
    await onSend(attempt.current);
    attempt.current = null;
  };
  return (
    <ChatPanel playerID="self" themeId="classic" chatMessages={chatMessages} playerMap={playerMap}
      sendChatMessage={lobby.starting || !onSend ? undefined : send}
      renderEntry={renderEntry}
      rootClassName="w-full min-w-0 xl:absolute xl:inset-0"
      panelClassName="settlehex-ui-pane flex h-64 flex-col overflow-hidden rounded-panel xl:h-full"
    />
  );
}
