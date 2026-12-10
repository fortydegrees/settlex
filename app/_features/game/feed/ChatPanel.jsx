import React, { useMemo, useState } from "react";
import { buildChatEntries, submitChatDraft } from "./chatMessages";
import { formatChatEntry } from "../../../../lib/shared/gameText";
import { FeedPanel } from "./FeedPanel";
import { FeedTokenRow } from "./FeedTokenRow";

const defaultComposerInputClassName =
  "settlehex-ui-feed-composer settlehex-ui-focus w-full rounded-control px-ui-3 py-ui-2 type-label";
const defaultFooterClassName =
  "settlehex-ui-feed-footer px-ui-3 py-ui-2.5";

const emptyRows = [
  {
    key: "chat-empty",
    animateArrival: false,
    tokens: [{ kind: "text", variant: "server", text: "No messages yet." }],
  },
];

const ChatPanelComponent = ({
  playerID,
  playerMap = {},
  themeId,
  chatMessages = [],
  arrivalMode = "live",
  renderEntry,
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
  const [localDraft, setLocalDraft] = useState("");
  const draft = controlledDraft === undefined ? localDraft : controlledDraft;
  const setDraft = controlledDraft === undefined ? setLocalDraft : onDraftChange;
  const [resumeAutoScrollKey, setResumeAutoScrollKey] = useState(0);
  const [sending, setSending] = useState(false);
  const [sendError, setSendError] = useState("");
  const canSend = playerID != null && typeof sendChatMessage === "function";

  const rows = useMemo(() => {
    const liveRows = buildChatEntries(chatMessages).map((entry) => ({
      key: entry.id,
      tokens: entry.kind === "activity"
        ? [{ kind: "text", variant: "server", text: entry.message }]
        : formatChatEntry(entry, playerMap),
    }));

    return liveRows.length > 0 ? liveRows : emptyRows;
  }, [chatMessages, playerMap]);

  const footer = canSend || composerDisabled ? (
    <form
      onSubmit={async (event) => {
        event.preventDefault();
        if (sending || composerDisabled) return;
        setSendError("");
        try {
          let result = submitChatDraft({ draft, playerID, sendChatMessage });
          if (typeof result?.then === "function") {
            setSending(true);
            result = await result;
          }
          if (result.sent) {
            setDraft?.(result.nextDraft);
            setResumeAutoScrollKey((value) => value + 1);
          }
        } catch (err) {
          setSendError(err?.message || "Couldn’t send. Try again.");
        } finally {
          setSending(false);
        }
      }}
    >
      <input
        type="text"
        value={draft}
        placeholder="Message..."
        readOnly={sending}
        disabled={composerDisabled}
        enterKeyHint="send"
        maxLength={280}
        onChange={(event) => setDraft?.(event.target.value)}
        className={composerInputClassName}
        aria-label="Chat message"
      />
      {sendError && <p role="alert" className="col-span-full type-caption text-ink-danger">{sendError}</p>}
    </form>
  ) : null;

  return (
    <FeedPanel
      arrivalMode={arrivalMode}
      title="Chat"
      rows={rows}
      footer={footer}
      autoScrollKey={
        chatMessages.length > 0
          ? chatMessages[chatMessages.length - 1]?.id ?? chatMessages.length
          : "chat-empty"
      }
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
      renderRow={(entry) => {
        const content = entry.tokens.map((token, tokenIndex) => (
          <FeedTokenRow key={`${entry.key}-${tokenIndex}`} token={token} themeId={themeId} />
        ));
        return renderEntry ? renderEntry(entry.key, content) : content;
      }}
    />
  );
};

export const ChatPanel = React.memo(ChatPanelComponent);
ChatPanel.displayName = "ChatPanel";
