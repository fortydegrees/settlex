"use client";
import { readBrowserStorage, writeBrowserStorage } from "../../../../lib/client/browserStorage.js";

import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { useMatchOpening } from "./MatchOpeningProvider";
import { useRouter } from "next/navigation";
import { Client } from "boardgame.io/react";
import { SocketIO } from "boardgame.io/multiplayer";
import { getMatchSetupData, isFriendChallengeMatch } from "../../../../lib/server/matches/matchSetupData.js";
import { Catan } from "../../../../lib/game-runtime/Game";
import { PostgameGameBoard } from "../../replay/PostgameGameBoard";
import { createReactionChannel } from "../../game/reactions/reactionChannel";
import { InterruptedDuelRecovery } from "./InterruptedDuelRecovery";
import { LiveMatchLoadingShell } from "./LiveMatchLoadingShell";
import { OpenMatchRoom } from "./OpenMatchRoom";
import { Button } from "../../../ui/Button";
import { PageFrame } from "../../../ui/PageFrame";
import { SiteAccountControl } from "../../account/SiteAccountMenu";
import { PageState } from "../../../ui/PageState";
import { ensurePlayAccount, loadCurrentAccount } from "../../account/accountSession";
import { subscribeAccountChanged } from "../../account/accountEvents";
import {
  getCredentialsStorageKey,
  writeLastActiveMatch
} from "../session/activeMatchStorage";
import { sanitizeDisplayName } from "../../../../lib/shared/playerIdentity";
import {
  getGameServerOrigin,
} from "../session/serverOrigins";
import { clearReleasedDuel, isInterruptedCredentialedDuel, recoverInterruptedDuel } from "./interruptedDuel";
import {
  createMatchRoomRefresh,
  resolveLiveMatchClientMode,
  resolveOpenSeatSelection,
} from "./matchRoomState";

const PLAYER_NAME_STORAGE_KEY = "settlehex:lobby:playerName";

const safeJson = async (res) => {
  try {
    return await res.json();
  } catch (err) {
    return null;
  }
};

const apiRequest = async ({ baseUrl, route, init }) => {
  const res = await fetch(`${baseUrl}${route}`, init);
  if (res.ok) return safeJson(res);

  const details = await safeJson(res);
  const message =
    details?.error || details?.message || `HTTP ${res.status} ${res.statusText}`;
  throw Object.assign(new Error(message), {
    status: res.status,
    code: details?.code,
  });
};

const appRequest = ({ route, init }) => apiRequest({ baseUrl: "", route, init });

function normalizeMatch(raw) {
  if (!raw) return null;
  const playersObj = raw?.players || {};
  const players = Object.values(playersObj).sort((a, b) => (a?.id ?? 0) - (b?.id ?? 0));
  return {
    matchID: raw?.matchID,
    gameName: raw?.gameName,
    metadata: raw?.metadata,
    setupData: raw?.setupData,
    players,
  };
}

export function MatchPageClient({
  matchID,
  initialPlayerID,
  initialCredentials,
  initialLiveMatch,
}) {
  const router = useRouter();

  const [playerName, setPlayerName] = useState("");
  const [match, setMatch] = useState(() => normalizeMatch(initialLiveMatch));
  const [isLoadingMatch, setIsLoadingMatch] = useState(false);
  const [error, setError] = useState("");
  const [matchError, setMatchError] = useState("");

  const [playerID, setPlayerID] = useState(initialPlayerID ?? "");
  const [credentials, setCredentials] = useState(initialCredentials ?? null);
  const [joinPending, setJoinPending] = useState(false);
  const [filledSeat, setFilledSeat] = useState(null);
  const [recoveryAction, setRecoveryAction] = useState(null);
  const recoveryRequest = useRef(null);
  const [spectatorMode, setSpectatorMode] = useState(false);

  const gameServer = useMemo(() => getGameServerOrigin(), []);
  const reactionChannel = useMemo(() => createReactionChannel(matchID), [matchID]);
  const CatanClient = useMemo(() => {
    return Client({
      game: Catan,
      board: PostgameGameBoard,
      multiplayer: reactionChannel.wrap(SocketIO({ server: gameServer })),
      loading: LiveMatchLoadingShell,
      debug: false,
    });
  }, [gameServer, reactionChannel]);
  const { refresh: refreshMatch, cancel: cancelMatchRefresh } = useMemo(() =>
    createMatchRoomRefresh({
      loadMatch: (signal) => appRequest({ route: `/api/matches/${matchID}`, init: { signal } }),
      onMatch: (data) => {
        setMatch(normalizeMatch(data));
        setFilledSeat(null);
      },
      onLoading: setIsLoadingMatch,
      onError: setMatchError,
    }),
  [matchID]);
  useEffect(() => cancelMatchRefresh, [cancelMatchRefresh]);

  useEffect(() => {
    let active = true;
    loadCurrentAccount()
      .then((response) => {
        if (active && response?.account?.currentUsername) {
          setPlayerName(response.account.currentUsername);
        }
      })
      .catch(() => {
        /* ignore */
      });
    refreshMatch();
    return () => { active = false; };
  }, [refreshMatch]);

  useEffect(() => {
    if (!playerID) return;
    if (credentials) return;
    try {
      const storedCreds = readBrowserStorage(window.localStorage,
        getCredentialsStorageKey({ matchID, playerID })
      );
      if (storedCreds) setCredentials(storedCreds);
    } catch (err) {
      // ignore
    }
  }, [credentials, matchID, playerID]);

  useEffect(() => {
    if (!credentials || recoveryRequest.current?.released) return;
    if (playerID == null || playerID === "") return;

    const seatedPlayer = match?.players?.find(
      (seat) => String(seat?.id) === String(playerID)
    );
    const persistedName =
      sanitizeDisplayName(seatedPlayer?.name) ||
      sanitizeDisplayName(playerName) ||
      undefined;

    writeLastActiveMatch(window.localStorage, {
      matchID,
      playerID: String(playerID),
      playerName: persistedName
    });
  }, [credentials, match, matchID, playerID, playerName]);

  const openSeats = useMemo(() => {
    if (!match?.players) return [];
    return match.players.filter((p) => !p?.name && p?.id != null);
  }, [match]);
  const hasTakenSeats = useMemo(
    () => Boolean(match?.players?.some((seat) => seat?.name)),
    [match]
  );
  const isFullMatch = Boolean(match?.players?.length) && openSeats.length === 0;
  // An old friend invite that was never accepted can't be joined any more.
  const isEndedInvite = Boolean(match && isFriendChallengeMatch(match) && !isFullMatch);
  const isSpectating = !credentials && (spectatorMode || isFullMatch);
  const confirmedFilled = filledSeat?.matchID === matchID && filledSeat?.playerID === playerID &&
    filledSeat?.credentials === credentials;
  const interruptedDuel = !confirmedFilled && isInterruptedCredentialedDuel({
    match,
    playerID,
    credentials,
  });
  const clientMode = resolveLiveMatchClientMode({
    interruptedDuel,
    credentials,
    playerID,
    isSpectating,
  });
  const opening = useMatchOpening();
  useLayoutEffect(() => {
    if (clientMode === "player" && !isEndedInvite) return opening?.enter(matchID);
  }, [opening, clientMode, isEndedInvite, matchID]);

  useEffect(() => {
    const nextPlayerID = resolveOpenSeatSelection({
      credentials,
      spectatorMode,
      openSeats,
      playerID,
    });
    if (nextPlayerID !== playerID) setPlayerID(nextPlayerID);
  }, [credentials, playerID, openSeats, spectatorMode]);

  const goBackToLobby = useCallback(() => {
    router.push("/");
  }, [router]);

  const joinSeat = async (event) => {
    event.preventDefault();
    setSpectatorMode(false);
    if (!playerID && playerID !== "0") {
      setError("Pick an open seat.");
      return;
    }

    setJoinPending(true);
    setError("");
    try {
      const ranked = getMatchSetupData(match)?.matchKind === "public";
      const { account } = ranked ? await loadCurrentAccount() : await ensurePlayAccount();
      if (ranked && account?.status !== "claimed") {
        setError("Sign in or create an account on the Account page, then return to take this seat.");
        return;
      }
      const joined = await appRequest({
        route: "/api/matches/join",
        init: {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            matchID,
            playerID: String(playerID),
          }),
        },
      });

      const nextCreds = joined?.playerCredentials;
      if (!nextCreds) throw new Error("Join succeeded but returned no credentials.");

      try {
        writeBrowserStorage(window.localStorage, PLAYER_NAME_STORAGE_KEY, account.currentUsername);
        writeBrowserStorage(window.localStorage,
          getCredentialsStorageKey({ matchID, playerID }),
          nextCreds
        );
      } catch (err) {
        // ignore
      }

      setCredentials(nextCreds);
      setPlayerName(account.currentUsername);
      router.replace(`/g/${matchID}`);
      await refreshMatch();
    } catch (err) {
      setError(err?.message || "Failed to join.");
      await refreshMatch();
    } finally {
      setJoinPending(false);
    }
  };

  const spectateMatch = useCallback(() => {
    setError("");
    setCredentials(null);
    setPlayerID("");
    setSpectatorMode(true);
    router.replace(`/g/${matchID}`);
  }, [matchID, router]);

  useEffect(() => {
    const reset = () => {
      recoveryRequest.current = null;
      setRecoveryAction(null);
    };
    reset();
    const unsubscribe = subscribeAccountChanged(reset);
    return () => {
      recoveryRequest.current = null;
      unsubscribe();
    };
  }, [matchID, playerID, credentials]);

  const leaveInterruptedDuel = async (action) => {
    if (recoveryRequest.current) return;
    const operation = {};
    const isCurrent = () => recoveryRequest.current === operation;
    recoveryRequest.current = operation;
    setRecoveryAction(action);
    setError("");
    cancelMatchRefresh();

    const accountId = match?.players?.find(player => String(player?.id) === String(playerID))?.data?.accountId;
    try {
      const status = await recoverInterruptedDuel({
        seat: { matchID, playerID },
        isCurrent,
        request: checkOnly => appRequest({
          route: "/api/matches/leave",
          init: {
            method: "PUT",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ matchID, playerID, accountId, credentials, checkOnly }),
            signal: AbortSignal.timeout(15_000),
          },
        }),
      });
      if (!isCurrent()) return;
      if (status === "filled") {
        // Stay on /g/:matchID with the authenticated seat. A document reload
        // could pick a stale credential cookie for a different seat.
        setFilledSeat({ matchID, playerID, credentials });
        recoveryRequest.current = null;
        setRecoveryAction(null);
        void refreshMatch();
        return;
      }
      if (status !== "released") throw new Error("seat retained");
      operation.released = true;
      try {
        clearReleasedDuel(window.localStorage, { matchID, playerID, credentials });
      } catch {
        /* Local cleanup is best-effort after the server releases the seat. */
      }
      router.replace(action === "search" ? "/?playOnline=1" : "/");
      // Keep this action busy until navigation commits.
    } catch (err) {
      if (!isCurrent()) return;
      recoveryRequest.current = null;
      setRecoveryAction(null);
      setError(err?.status === 401 || err?.status === 403
        ? "Use the account that joined this duel and try again."
        : "Couldn’t confirm you left the duel. Try again.");
    }
  };

  if (clientMode === "interrupted") {
    return (
      <InterruptedDuelRecovery
        pendingAction={recoveryAction}
        error={error || matchError}
        onReturnToLobby={() => leaveInterruptedDuel("lobby")}
        onLookAgain={() => leaveInterruptedDuel("search")}
      />
    );
  }

  if (isEndedInvite) {
    return (
      <PageFrame width="narrow" account={<SiteAccountControl />}>
        <h1 className="sr-only">Friend invite</h1>
        <PageState
          headingLevel={2}
          title="This invite has ended"
          body="Ask your friend for a new link. Play a Friend now opens a lobby you can share."
          actions={<Button variant="secondary" size="sm" onClick={goBackToLobby}>Back to home</Button>}
        />
      </PageFrame>
    );
  }

  if (clientMode === "player") {
    return (
      <CatanClient
        matchID={matchID}
        reactionChannel={reactionChannel}
        playerID={playerID}
        credentials={credentials}
        matchMetadata={match?.players ?? []}
        returnMatchID={getMatchSetupData(match)?.lobbyId ? matchID : null}
        isPublicMatchmaking={getMatchSetupData(match)?.matchKind === "public"}
      />
    );
  }

  if (clientMode === "spectator") {
    return (
      <CatanClient
        matchID={matchID}
        reactionChannel={reactionChannel}
        playerID={null}
        matchMetadata={match?.players ?? []}
        isPublicMatchmaking={getMatchSetupData(match)?.matchKind === "public"}
      />
    );
  }

  return (
    <OpenMatchRoom
      matchID={matchID}
      gameServer={gameServer}
      match={match}
      openSeats={openSeats}
      hasTakenSeats={hasTakenSeats}
      playerName={playerName}
      playerID={playerID}
      isLoadingMatch={isLoadingMatch}
      joinPending={joinPending}
      error={error || matchError}
      onSeatChange={(nextPlayerID) => {
        setSpectatorMode(false);
        setPlayerID(nextPlayerID);
      }}
      onJoin={joinSeat}
      onSpectate={spectateMatch}
      onRefresh={refreshMatch}
    />
  );
}
