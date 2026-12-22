import React, { memo, useCallback, useMemo, useState } from "react";
import { MobileMetaRail } from "../../game/feed/LeftMetaRail";
import { useChatDraft } from "../../game/feed/useChatDraft";
import { DEFAULT_THEME_ID } from "../../theme/themes";
import { DEFAULT_PLAYER_COLOR_ID } from "../../theme/playerColors";
import { openingLog, tiles } from "./opening";
import scenario from "../scenarios/new_dev_game.json";

const players = { "0": { name: "You", color: DEFAULT_PLAYER_COLOR_ID, isYou: true } };
const context = { phase: "placement", currentPlayer: "0", turn: 1 };
const turnContext = { ...context, phase: "main", turn: scenario.ctx.turn };

// Exercise the match drawer without a transport, account or persistent chat.
export const OpeningFeed = memo(function OpeningFeed({ state, panel, setPanel }) {
  const [draft, setDraft] = useChatDraft();
  const [chatMessages, setMessages] = useState([
    { id: "local", kind: "activity", payload: "Only you can see this chat." },
  ]);
  const sendChatMessage = useCallback(payload => {
    setMessages(history => [...history, { id: history.length, sender: "0", payload }]);
  }, []);
  const entries = useMemo(() => openingLog(state), [state]);
  return (
    <MobileMetaRail isPhoneLayout entries={entries} logContext={state.hand ? turnContext : context} boardTiles={tiles}
      logPlayerMap={players} themeId={DEFAULT_THEME_ID} playerID="0"
      bgioProps={{ chatMessages, sendChatMessage }} draft={draft} onDraftChange={setDraft}
      mobileActivePanel={panel} onMobileActivePanelChange={setPanel} />
  );
});
