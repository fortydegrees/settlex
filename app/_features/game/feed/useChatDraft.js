import { useEffect, useState } from "react";

// Keep the timer with the draft so changing tabs or resizing the game
// doesn't restart the five-second window for recovering a blocked message.
export function useChatDraft() {
  const [draft, setDraft] = useState({ text: "" });
  useEffect(() => {
    if (!draft.blockedText) return;
    const timer = window.setTimeout(() => {
      setDraft(current => current === draft ? { text: "" } : current);
    }, 5000);
    return () => window.clearTimeout(timer);
  }, [draft]);
  return [draft, setDraft];
}
