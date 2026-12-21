import React, { useMemo, useRef, useState } from "react";
import { InlineNotice } from "../../../ui/InlineNotice";
import { useChatDraft } from "./useChatDraft";
import { buildChatEntries, submitChatDraft } from "./chatMessages";
import { CHAT_BLOCKED } from "../../../../lib/shared/chatModeration";
import { formatChatEntry } from "../../../../lib/shared/gameText";
import { FeedPanel } from "./FeedPanel";
import { FeedTokenRow } from "./FeedTokenRow";
import { ChatMuteContext, PlayerChatMenu } from "./PlayerChatMenu";

const defaultComposerInputClassName =
  "settlehex-ui-feed-composer settlehex-ui-focus w-full rounded-control px-ui-3 py-ui-2 type-label";
const defaultFooterClassName =
  "settlehex-ui-feed-footer px-ui-3 py-ui-2.5";

const emptyRow = (text) => [
  {
    key: "chat-empty",
    animateArrival: false,
    tokens: [{ kind: "text", variant: "server", text }],
  },
];

const welcomeRow = {
  key: "settlehex-welcome",
  animateArrival: false,
  tokens: [{ kind: "text", variant: "server", text: "Welcome to SettleHex! Say hi!" }],
};

const ChatPanelComponent = ({
  desktopFeed = false,
  playerID,
  playerMap = {},
  themeId,
  chatMessages = [],
  arrivalMode = "live",
  showArrivals = true,
  renderEntry,
  showPlayerMenuHeader = false,
  sendChatMessage,
  composerDisabled = false,
  draft: controlledDraft,
  onDraftChange,
  rootClassName = "w-full",
  headerClassName = "settlehex-ui-feed-header px-ui-4 py-ui-2 type-action-small text-ink-secondary",
  panelClassName =
    "settlehex-ui-hud flex h-[20vh] xl:h-[24vh] flex-col overflow-hidden select-text",
  composerInputClassName = defaultComposerInputClassName,
  footerClassName = defaultFooterClassName,
}) => {
  const inputRef = useRef(null);
  const [localDraft, setLocalDraft] = useChatDraft();
  const draft = controlledDraft === undefined ? localDraft : controlledDraft;
  const setDraft = controlledDraft === undefined ? setLocalDraft : onDraftChange;
  const [resumeAutoScrollKey, setResumeAutoScrollKey] = useState(0);
  const [sending, setSending] = useState(false);
  const [sendError, setSendError] = useState("");
  const canSend = playerID != null && typeof sendChatMessage === "function";
  const chat = React.useContext(ChatMuteContext);

  const rows = useMemo(() => {
    const collapsed = new Set();
    const liveRows = desktopFeed && canSend && arrivalMode === "live" ? [welcomeRow] : [];
    for (const entry of buildChatEntries(chatMessages)) {
      if (entry.kind === "activity") {
        liveRows.push({ key: entry.id, tokens: [{ kind: "text", variant: "server", text: entry.message }] });
        continue;
      }
      // Lobby sender IDs point at per-message appearance snapshots, not accounts.
      const player = playerMap[entry.actorId];
      const chatKey = player?.isYou || entry.actorId === String(playerID)
        ? null : (player?.chatKey ?? entry.actorId);
      const muted = chat?.muted.has(chatKey);
      if (muted && collapsed.has(chatKey)) continue;
      const tokens = formatChatEntry(entry, playerMap);
      if (muted) {
        // Leave one way back to the menu, even for a visitor without a seat.
        collapsed.add(chatKey);
        liveRows.push({ key: entry.id, chatKey, animateArrival: false,
          tokens: [tokens[0], { kind: "text", variant: "server", text: " · Muted" }] });
      } else {
        liveRows.push({ key: entry.id, chatKey, tokens });
      }
    }

    if (liveRows.length) return liveRows;
    if (arrivalMode === "quiet") return emptyRow("No chat recorded for this game.");
    return canSend ? emptyRow("Say hi!") : emptyRow("Messages will appear here.");
  }, [chat, chatMessages, playerID, playerMap, desktopFeed, canSend, arrivalMode]);

  const renderRow = React.useCallback((entry) => {
    const content = entry.tokens.map((token, tokenIndex) => {
      const key = `${entry.key}-${tokenIndex}`;
      return chat && entry.chatKey && token.kind === "player"
        ? <PlayerChatMenu key={key} chatKey={entry.chatKey} player={token} showHeader={showPlayerMenuHeader} />
        : <FeedTokenRow key={key} token={token} themeId={themeId} />;
    });
    if (entry === welcomeRow) return <em>{content}</em>;
    return renderEntry ? renderEntry(entry.key, content) : content;
  }, [chat, showPlayerMenuHeader, themeId, renderEntry]);

  const footer = canSend || composerDisabled ? (
    <form
      onSubmit={async (event) => {
        event.preventDefault();
        if (sending || composerDisabled || !draft.text.trim()) return;
        setSendError("");
        try {
          let result = submitChatDraft({ draft: draft.text, playerID, sendChatMessage });
          if (typeof result?.then === "function") {
            setSending(true);
            result = await result;
          }
          setDraft?.({ text: result.nextDraft, blockedText: result.blockedText });
          if (result.sent) setResumeAutoScrollKey((value) => value + 1);
        } catch (err) {
          setSendError(err?.message || "Couldn’t send. Try again.");
        } finally {
          setSending(false);
        }
      }}
    >
      <InlineNotice
        className="mb-ui-1 flex items-center justify-between gap-ui-1 type-caption text-ink-danger"
        actions={
          <button type="button"
            className="settlehex-ui-focus settlehex-ui-link settlehex-ui-link-underlined -my-ui-1 -mr-ui-2 h-11 w-11 shrink-0 rounded-small type-action-small text-ink-primary"
            onClick={() => {
              setDraft?.(current => current.blockedText ? { text: current.blockedText } : current);
              inputRef.current?.focus();
            }}>
            Edit
          </button>
        }
      >
        {draft.blockedText && CHAT_BLOCKED}
      </InlineNotice>
      <InlineNotice className="mb-ui-1 type-caption text-ink-danger">{sendError}</InlineNotice>
      <input
        ref={inputRef}
        type="text"
        value={draft.text}
        placeholder="Message..."
        readOnly={sending}
        disabled={composerDisabled}
        enterKeyHint="send"
        maxLength={280}
        onChange={(event) => {
          setSendError("");
          setDraft?.({ text: event.target.value });
        }}
        className={composerInputClassName}
        aria-label="Chat message"
      />
    </form>
  ) : null;

  return (
    <FeedPanel
      desktopFeed={desktopFeed ? "chat" : undefined}
      arrivalMode={showArrivals ? arrivalMode : "quiet"}
      followTail
      title="Chat"
      rows={rows}
      footer={footer}
      autoScrollKey={rows.at(-1).key}
      resumeAutoScrollKey={resumeAutoScrollKey}
      autoScrollIdleMs={12000}
      rootClassName={rootClassName}
      trackPanelInteraction={true}
      panelClassName={panelClassName}
      headerClassName={headerClassName}
      contentWrapClassName="min-h-0 flex-1"
      scrollViewportClassName="h-full overflow-y-auto px-ui-3"
      scrollClassName="feed-panel-scroll chat-panel-scroll"
      fadeClassName="feed-panel-fade chat-panel-fade"
      entryClassName="feed-panel-entry chat-panel-entry break-words type-body-small text-ink-primary"
      contentClassName="space-y-ui-1.5 py-ui-2 type-body-small"
      footerClassName={footerClassName}
      renderRow={renderRow}
    />
  );
};

export const ChatPanel = React.memo(ChatPanelComponent);
ChatPanel.displayName = "ChatPanel";
