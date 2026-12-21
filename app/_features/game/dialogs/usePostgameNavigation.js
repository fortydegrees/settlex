import { useEffect, useRef, useState } from "react";
import { useMatchAlerts } from "../../matches/alerts/useMatchAlerts";
import { runGameOverLobbyAction, shouldOfferMatchAlertResume } from "./gameOverAlertLifecycle";
import { exitToHome, getPostgameAction, resolvePostgameDestination } from "./postgameDestinations";

function useBotAvailability(check) {
  const [botsAvailable, setBotsAvailable] = useState(null);
  useEffect(() => {
    if (!check) return;
    setBotsAvailable(null);
    const controller = new AbortController();
    const timeout = setTimeout(() => {
      controller.abort();
      setBotsAvailable(false);
    }, 8000);
    fetch("/api/matches/bot-opponents", { signal: controller.signal, cache: "no-store" })
      .then((response) => response.ok ? response.json() : null)
      .then((body) => {
        if (!controller.signal.aborted) setBotsAvailable(Boolean(body?.opponents?.length));
      })
      .catch(() => { if (!controller.signal.aborted) setBotsAvailable(false); })
      .finally(() => clearTimeout(timeout));
    return () => {
      clearTimeout(timeout);
      controller.abort();
    };
  }, [check]);
  return botsAvailable;
}

export function usePostgameNavigation({ identity, matchID, livePlayerID, returnMatchID, isPublicMatchmaking, botMatch }) {
  const { preference, resume } = useMatchAlerts();
  const action = getPostgameAction({ returnMatchID, livePlayerID, isPublicMatchmaking, botMatch });
  const botsAvailable = useBotAvailability(action?.id === "bot");
  const eligible = shouldOfferMatchAlertResume({
    preference, matchID, opponentType: botMatch ? "bot" : "human",
  });
  const [state, setState] = useState({});
  const { confirm, pending, error, alertError, resuming } = state.identity === identity ? state : {};
  const current = useRef(null);
  useEffect(() => {
    // Back can restore the entire finished game, including the busy button.
    const restore = (event) => {
      if (event.persisted && current.current) {
        current.current = null;
        setState({});
      }
    };
    window.addEventListener("pageshow", restore);
    return () => {
      current.current = null;
      window.removeEventListener("pageshow", restore);
    };
  }, [identity]);

  const go = async (choice, shouldResume) => {
    if (current.current) return;
    if (eligible && shouldResume === undefined) {
      setState({ identity, confirm: choice });
      return;
    }
    const request = {};
    current.current = request;
    setState({ identity, confirm, pending: choice.id, resuming: shouldResume });
    const result = await runGameOverLobbyAction({
      shouldResume: eligible && shouldResume,
      resumeMatchAlerts: resume,
      onLobby: async () => {
        if (current.current !== request) return;
        const destination = await resolvePostgameDestination(choice, returnMatchID);
        if (current.current === request) window.location.assign(destination);
      },
    });
    if (result.returnedToLobby || current.current !== request) return;
    current.current = null;
    setState({ identity, confirm: result.error ? choice : null, alertError: result.error, error: result.lobbyError });
  };

  // Hold the button's place while checking. A late response must not
  // replace Match stats with a different action under the pointer.
  const checking = action?.id === "bot" && botsAvailable == null;
  return {
    play: action && (action.id !== "bot" || botsAvailable !== false)
      ? { ...action, checking, onClick: () => go(action) } : null,
    exit: () => go(exitToHome),
    error, pending, confirm, alertError, resuming,
    continueWithAlerts: () => go(confirm, true),
    continueWithoutAlerts: () => go(confirm, false),
    cancel: () => { if (!current.current) setState({}); },
  };
}
