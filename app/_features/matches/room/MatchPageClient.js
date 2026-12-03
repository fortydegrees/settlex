"use client";
import { readBrowserStorage, writeBrowserStorage, removeBrowserStorage } from "../../../../lib/client/browserStorage.js";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Client } from "boardgame.io/react";
import { SocketIO } from "boardgame.io/multiplayer";
import { authClient } from "../../../../lib/client/authClient";
import {
  isFriendChallengeMatch,
  resolveFriendChallengeState,
} from "../../../../lib/server/matches/friendChallenge.js";
import { Catan } from "../../../../lib/game-runtime/Game";
import { PostgameGameBoard } from "../../replay/PostgameGameBoard";
import { InterruptedDuelRecovery } from "./InterruptedDuelRecovery";
import { LobbyRoom } from "../lobby/LobbyRoom";
import { useLobbyRoom } from "../lobby/useLobbyRoom";
import { LiveMatchLoadingShell } from "./LiveMatchLoadingShell";
import { OpenMatchRoom } from "./OpenMatchRoom";
import { PendingFriendChallengeScreen } from "./PendingFriendChallengeScreen";
import { provisionFriendChallengeGuestIdentity } from "./friendChallengeClient";
import {
  clearLastActiveMatch,
  getCredentialsStorageKey,
  readLastActiveMatch,
  writeLastActiveMatch
} from "../session/activeMatchStorage";
import { clearPendingFriendChallenge, getFriendChallengeCancellationStatus } from "../session/pendingFriendChallenge";
import { sanitizeDisplayName } from "../../../../lib/shared/playerIdentity";
import {
  getGameServerOrigin,
} from "../session/serverOrigins";
import { isInterruptedCredentialedDuel } from "./interruptedDuel";
import {
  buildInterruptedDuelLeavePayload,
  createMatchRoomRefresh,
  resolveInterruptedDuelLeaveFailure,
  resolveLiveMatchClientMode,
  resolveOpenSeatSelection,
} from "./matchRoomState";

const PLAYER_NAME_STORAGE_KEY = "settlehex:lobby:playerName";
const PLAYER_EMOJI_STORAGE_KEY = "settlehex:lobby:playerEmoji";
const PLAYER_COLOR_STORAGE_KEY = "settlehex:lobby:playerColor";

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
const loadCurrentAccount = () => appRequest({ route: "/api/account/me" });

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
  const pendingChallengeDepartureRef = useRef(null);
  const previousChallengeRouteRef = useRef(null);
  const autoCancelSentMatchRef = useRef(null);
  const exitCleanupGenerationRef = useRef(0);

  const [playerName, setPlayerName] = useState("");
  const [playerNameReadOnly, setPlayerNameReadOnly] = useState(false);
  const [match, setMatch] = useState(() => normalizeMatch(initialLiveMatch));
  const [isLoadingMatch, setIsLoadingMatch] = useState(false);
  const [error, setError] = useState("");
  const [matchError, setMatchError] = useState("");
  const [challengeActionError, setChallengeActionError] = useState("");

  const [playerID, setPlayerID] = useState(initialPlayerID ?? "");
  const [credentials, setCredentials] = useState(initialCredentials ?? null);
  const [joinPending, setJoinPending] = useState(false);
  const [cancelPending, setCancelPending] = useState(false);
  const [recoveryPending, setRecoveryPending] = useState(false);
  const [spectatorMode, setSpectatorMode] = useState(false);

  const gameServer = useMemo(() => getGameServerOrigin(), []);
  const challengeUrl = `/g/${matchID}`;
  const CatanClient = useMemo(() => {
    return Client({
      game: Catan,
      board: PostgameGameBoard,
      multiplayer: SocketIO({ server: gameServer }),
      loading: LiveMatchLoadingShell,
      debug: false,
    });
  }, [gameServer]);
  const isFriendChallenge = useMemo(
    () => Boolean(match && isFriendChallengeMatch(match)),
    [match]
  );
  const friendChallengeState = useMemo(() => {
    if (!match || !isFriendChallenge) return null;
    return resolveFriendChallengeState(match, { now: new Date() });
  }, [isFriendChallenge, match]);
  const pendingChallengeState =
    friendChallengeState?.status === "pending" ? friendChallengeState : null;
  const expiredChallengeState =
    friendChallengeState?.status === "expired" ? friendChallengeState : null;
  const pendingChallengeMatchID = pendingChallengeState?.matchID ?? null;
  const isChallengeInviter = Boolean(
    pendingChallengeState &&
      credentials &&
      String(playerID) === String(pendingChallengeState.inviterSeatId)
  );
  pendingChallengeDepartureRef.current =
    isChallengeInviter && pendingChallengeState
      ? {
          matchID: pendingChallengeState.matchID,
          playerID: String(pendingChallengeState.inviterSeatId),
          credentials,
        }
      : null;

  const { refresh: refreshMatch, cancel: cancelMatchRefresh } = useMemo(() =>
    createMatchRoomRefresh({
      loadMatch: (signal) => appRequest({ route: `/api/matches/${matchID}`, init: { signal } }),
      onMatch: (data) => setMatch(normalizeMatch(data)),
      onLoading: setIsLoadingMatch,
      onError: setMatchError,
    }),
  [matchID]);
  useEffect(() => cancelMatchRefresh, [cancelMatchRefresh]);

  const refreshPendingChallenge = useCallback(async () => {
    setChallengeActionError("");
    await refreshMatch();
  }, [refreshMatch]);

  const updateChallengePlayerName = useCallback((nextName) => {
    setPlayerName(nextName);
    setChallengeActionError("");
  }, []);

  const requestChallengeCancellationOnExit = useCallback(
    (challenge = pendingChallengeDepartureRef.current) => {
      if (
        !challenge?.credentials ||
        autoCancelSentMatchRef.current === challenge.matchID
      ) {
        return;
      }

      autoCancelSentMatchRef.current = challenge.matchID;
      const route = `/api/challenges/${challenge.matchID}/cancel`;
      const body = JSON.stringify({ credentials: challenge.credentials });

      let queued = false;
      try {
        queued = navigator.sendBeacon(
          route,
          new Blob([body], { type: "application/json" })
        );
      } catch (err) {
        // Fall back to a keepalive request below.
      }

      if (!queued) {
        void fetch(route, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body,
          keepalive: true,
        }).catch(() => {
          /* The homepage retries cancellation if the pending pointer remains. */
        });
      }
    }, []
  );

  useEffect(() => {
    const previousRoute = previousChallengeRouteRef.current;
    if (previousRoute?.matchID && previousRoute.matchID !== matchID) {
      requestChallengeCancellationOnExit(previousRoute.challenge);
    }

    previousChallengeRouteRef.current = {
      matchID,
      challenge: pendingChallengeDepartureRef.current,
    };
  }, [
    credentials,
    isChallengeInviter,
    matchID,
    pendingChallengeState?.matchID,
    pendingChallengeState?.inviterSeatId,
    requestChallengeCancellationOnExit,
  ]);

  useEffect(() => {
    const cancelOnPageHide = () => requestChallengeCancellationOnExit();
    window.addEventListener("pagehide", cancelOnPageHide);
    exitCleanupGenerationRef.current += 1;

    return () => {
      window.removeEventListener("pagehide", cancelOnPageHide);
      const cleanupGeneration = ++exitCleanupGenerationRef.current;
      queueMicrotask(() => {
        if (exitCleanupGenerationRef.current === cleanupGeneration) {
          requestChallengeCancellationOnExit();
        }
      });
    };
  }, [requestChallengeCancellationOnExit]);

  const ensureBetterAuthSession = useCallback(async () => {
    const current = await authClient.getSession();
    if (current?.data?.user?.id) {
      return current.data;
    }

    const created = await authClient.signIn.anonymous();
    if (created?.error) {
      throw new Error(created.error.message || "Failed to start guest session.");
    }

    if (!created?.data?.user?.id) {
      throw new Error("Failed to start guest session.");
    }

    return created.data;
  }, []);

  const upsertGuestIdentity = useCallback(async () => {
    const nextName = playerName.trim();
    if (!nextName) {
      throw new Error("Pick a player name first.");
    }

    return provisionFriendChallengeGuestIdentity({
      loadCurrentAccount,
      ensureAnonymousSession: ensureBetterAuthSession,
      upsertGuestIdentity: () =>
        appRequest({
          route: "/api/account/guest",
          init: {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              username: nextName,
              avatarEmoji: (() => {
                try {
                  return (
                    readBrowserStorage(window.localStorage, PLAYER_EMOJI_STORAGE_KEY) || "😀"
                  );
                } catch (err) {
                  return "😀";
                }
              })(),
              avatarColor: (() => {
                try {
                  return (
                    readBrowserStorage(window.localStorage, PLAYER_COLOR_STORAGE_KEY) ||
                    "royal"
                  );
                } catch (err) {
                  return "royal";
                }
              })(),
            }),
          },
        }),
    });
  }, [ensureBetterAuthSession, playerName]);

  useEffect(() => {
    try {
      const stored = readBrowserStorage(window.localStorage, PLAYER_NAME_STORAGE_KEY);
      if (stored) setPlayerName(stored);
    } catch (err) {
      // ignore
    }
    let active = true;
    loadCurrentAccount()
      .then((response) => {
        if (active && response?.account?.currentUsername) {
          setPlayerName(response.account.currentUsername);
          setPlayerNameReadOnly(true);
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
    if (!credentials) return;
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

  useEffect(() => {
    if (!pendingChallengeMatchID) return undefined;

    let active = true;
    const poll = async () => {
      await refreshMatch();
      if (active) timeout = setTimeout(poll, 1500);
    };
    let timeout = setTimeout(poll, 1500);
    return () => {
      active = false;
      clearTimeout(timeout);
    };
  }, [pendingChallengeMatchID, refreshMatch]);

  const openSeats = useMemo(() => {
    if (!match?.players) return [];
    return match.players.filter((p) => !p?.name && p?.id != null);
  }, [match]);
  const hasTakenSeats = useMemo(
    () => Boolean(match?.players?.some((seat) => seat?.name)),
    [match]
  );
  const isFullMatch = Boolean(match?.players?.length) && openSeats.length === 0;
  const isSpectating = !credentials && (spectatorMode || isFullMatch);
  const interruptedDuel = isInterruptedCredentialedDuel({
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

  useEffect(() => {
    const nextPlayerID = resolveOpenSeatSelection({
      credentials,
      pendingChallengeState,
      spectatorMode,
      openSeats,
      playerID,
    });
    if (nextPlayerID !== playerID) setPlayerID(nextPlayerID);
  }, [credentials, pendingChallengeState, playerID, openSeats, spectatorMode]);

  const handleLobbySeated = useCallback(({ playerID: seatID, credentials: seatCredentials, playerName: seatName }) => {
    const nextPlayerName = sanitizeDisplayName(seatName) || sanitizeDisplayName(playerName) || undefined;
    try {
      if (nextPlayerName) writeBrowserStorage(window.localStorage, PLAYER_NAME_STORAGE_KEY, nextPlayerName);
      writeBrowserStorage(window.localStorage, getCredentialsStorageKey({ matchID, playerID: seatID }), seatCredentials);
      writeLastActiveMatch(window.localStorage, { matchID, playerID: seatID, playerName: nextPlayerName });
    } catch (err) {
      // Storage is best-effort; the credential cookie also restores the seat.
    }
    setSpectatorMode(false);
    setPlayerID(seatID);
    setCredentials(seatCredentials);
    if (nextPlayerName) setPlayerName(nextPlayerName);
  }, [matchID, playerName]);

  const handleLobbyLeft = useCallback((seat, destination = "/") => {
    if (seat?.playerID != null) {
      try {
        removeBrowserStorage(window.localStorage, getCredentialsStorageKey({ matchID, playerID: seat.playerID }));
        const activeMatch = readLastActiveMatch(window.localStorage);
        if (activeMatch?.matchID === matchID) clearLastActiveMatch(window.localStorage);
      } catch (err) {
        // Local cleanup is best-effort after the server releases the seat.
      }
    }
    setCredentials(null);
    router.replace(destination);
  }, [matchID, router]);

  const lobby = useLobbyRoom({
    matchID,
    match,
    playerID,
    credentials,
    refreshMatch,
    ensureIdentity: upsertGuestIdentity,
    onSeated: handleLobbySeated,
    onLeft: handleLobbyLeft,
  });

  const acceptFriendChallenge = async (event) => {
    event.preventDefault();
    if (!pendingChallengeState?.inviteeSeatId) {
      setError("This challenge is no longer available.");
      return;
    }
    if (!playerName || !playerName.trim()) {
      setError("Pick a player name first.");
      return;
    }

    setSpectatorMode(false);
    setJoinPending(true);
    setError("");
    setChallengeActionError("");
    try {
      const accountResponse = await upsertGuestIdentity();
      const accepted = await appRequest({
        route: `/api/challenges/${matchID}/accept`,
        init: {
          method: "POST",
        },
      });

      const nextPlayerID = String(
        accepted?.playerID ?? pendingChallengeState.inviteeSeatId
      );
      const nextCreds = accepted?.playerCredentials;
      if (!nextCreds) {
        throw new Error("Join succeeded but returned no credentials.");
      }

      const account = accountResponse?.account ?? null;
      const nextPlayerName =
        sanitizeDisplayName(account?.currentUsername) ||
        sanitizeDisplayName(playerName) ||
        undefined;

      try {
        if (nextPlayerName) writeBrowserStorage(window.localStorage, PLAYER_NAME_STORAGE_KEY, nextPlayerName);
        writeBrowserStorage(window.localStorage,
          getCredentialsStorageKey({ matchID, playerID: nextPlayerID }),
          nextCreds
        );
        writeLastActiveMatch(window.localStorage, {
          matchID,
          playerID: nextPlayerID,
          playerName: nextPlayerName,
        });
        clearPendingFriendChallenge(window.localStorage);
      } catch (err) {
        // ignore
      }

      setPlayerID(nextPlayerID);
      setCredentials(nextCreds);
      if (nextPlayerName) {
        setPlayerName(nextPlayerName);
      }
      router.replace(`/g/${matchID}`);
      await refreshMatch();
    } catch (err) {
      setChallengeActionError(err?.message || "Failed to join challenge.");
      await refreshMatch();
    } finally {
      setJoinPending(false);
    }
  };

  const cancelFriendChallenge = useCallback(async () => {
    if (!pendingChallengeState?.inviterSeatId) return;

    setCancelPending(true);
    setError("");
    setChallengeActionError("");
    try {
      const inviterSeatId = String(pendingChallengeState.inviterSeatId);
      let inviterCredentials = credentials;

      try {
        inviterCredentials =
          inviterCredentials ||
          readBrowserStorage(window.localStorage,
            getCredentialsStorageKey({ matchID, playerID: inviterSeatId })
          );
      } catch (err) {
        // ignore
      }

      if (!inviterCredentials) {
        throw new Error("Missing challenge credentials. Refresh and try again.");
      }

      const cancellation = await appRequest({
        route: `/api/challenges/${matchID}/cancel`,
        init: {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            credentials: inviterCredentials,
          }),
        },
      });

      const status = getFriendChallengeCancellationStatus(cancellation);
      if (status === "cancel-failed") {
        throw new Error("The server did not confirm cancellation. Refresh the invite and try again.");
      }
      if (status === "accepted") {
        pendingChallengeDepartureRef.current = null;
        autoCancelSentMatchRef.current = matchID;
        clearPendingFriendChallenge(window.localStorage);
        await refreshMatch();
        return;
      }

      pendingChallengeDepartureRef.current = null;
      autoCancelSentMatchRef.current = matchID;

      try {
        clearPendingFriendChallenge(window.localStorage);
        removeBrowserStorage(window.localStorage,
          getCredentialsStorageKey({ matchID, playerID: inviterSeatId })
        );
        const activeMatch = readLastActiveMatch(window.localStorage);
        if (
          activeMatch?.matchID === matchID &&
          activeMatch?.playerID === inviterSeatId
        ) {
          clearLastActiveMatch(window.localStorage);
        }
      } catch (err) {
        // ignore
      }

      router.replace("/");
    } catch (err) {
      setChallengeActionError(err?.message || "Failed to cancel challenge.");
      await refreshMatch();
    } finally {
      setCancelPending(false);
    }
  }, [credentials, matchID, pendingChallengeState, refreshMatch, router]);

  const goBackToLobby = useCallback(() => {
    router.push("/");
  }, [router]);

  const joinSeat = async (event) => {
    event.preventDefault();
    setSpectatorMode(false);
    if (!playerName || !playerName.trim()) {
      setError("Pick a player name first.");
      return;
    }
    if (!playerID && playerID !== "0") {
      setError("Pick an open seat.");
      return;
    }

    setJoinPending(true);
    setError("");
    try {
      const account = await upsertGuestIdentity();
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
        writeBrowserStorage(window.localStorage, PLAYER_NAME_STORAGE_KEY, account?.account?.currentUsername || playerName.trim());
        writeBrowserStorage(window.localStorage,
          getCredentialsStorageKey({ matchID, playerID }),
          nextCreds
        );
      } catch (err) {
        // ignore
      }

      setCredentials(nextCreds);
      if (account?.account?.currentUsername) {
        setPlayerName(account.account.currentUsername);
      }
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

  const leaveInterruptedDuel = async ({ lookAgain = false } = {}) => {
    setRecoveryPending(true);
    setError("");
    try {
      await appRequest({
        route: "/api/matches/leave",
        init: {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(buildInterruptedDuelLeavePayload({
            matchID,
            playerID,
            credentials,
          })),
        },
      });

      try {
        removeBrowserStorage(window.localStorage,
          getCredentialsStorageKey({ matchID, playerID })
        );
        const activeMatch = readLastActiveMatch(window.localStorage);
        if (
          activeMatch?.matchID === matchID &&
          activeMatch?.playerID === String(playerID)
        ) {
          clearLastActiveMatch(window.localStorage);
        }
      } catch (err) {
        /* Local cleanup is best-effort after the server releases the seat. */
      }

      setCredentials(null);
      router.replace(lookAgain ? "/?playOnline=1" : "/");
    } catch (error) {
      const failure = resolveInterruptedDuelLeaveFailure(error);
      if (failure.refreshMatch) {
        await refreshMatch();
        return;
      }
      setError(failure.message);
    } finally {
      setRecoveryPending(false);
    }
  };

  if (lobby.showRoom) {
    return (
      <LobbyRoom
        view={lobby.view}
        lobbyState={lobby.lobbyState}
        matchID={matchID}
        seatedPlayerID={lobby.seatedPlayerID}
        playerName={playerName}
        playerNameReadOnly={playerNameReadOnly}
        pending={lobby.pending}
        error={lobby.error || (lobby.view === "closed" ? "" : matchError)}
        onPlayerNameChange={(nextName) => {
          setPlayerName(nextName);
          lobby.setError("");
        }}
        onJoin={lobby.join}
        onStart={lobby.start}
        onLeave={() => lobby.leave()}
        onBack={lobby.seatedPlayerID ? () => lobby.leave() : goBackToLobby}
        onBrowse={lobby.seatedPlayerID ? () => lobby.leave("/lobbies") : () => router.push("/lobbies")}
      />
    );
  }

  if (pendingChallengeState || expiredChallengeState) {
    return (
      <PendingFriendChallengeScreen
        mode={
          expiredChallengeState
            ? "expired"
            : isChallengeInviter
            ? "inviter"
            : "invitee"
        }
        matchID={matchID}
        challengeUrl={challengeUrl}
        match={match}
        challengeState={pendingChallengeState ?? expiredChallengeState}
        playerName={playerName}
        playerNameReadOnly={playerNameReadOnly}
        setPlayerName={updateChallengePlayerName}
        joinPending={joinPending}
        cancelPending={cancelPending}
        isLoadingMatch={isLoadingMatch}
        error={
          (pendingChallengeState && challengeActionError) || error || matchError
        }
        onJoin={acceptFriendChallenge}
        onCancel={cancelFriendChallenge}
        onRefresh={refreshPendingChallenge}
        onBackToLobby={goBackToLobby}
      />
    );
  }

  if (clientMode === "interrupted") {
    return (
      <InterruptedDuelRecovery
        pending={recoveryPending}
        error={error || matchError}
        onReturnToLobby={() => leaveInterruptedDuel()}
        onLookAgain={() => leaveInterruptedDuel({ lookAgain: true })}
      />
    );
  }

  if (clientMode === "player") {
    return (
      <CatanClient
        matchID={matchID}
        playerID={playerID}
        credentials={credentials}
        matchMetadata={match?.players ?? []}
      />
    );
  }

  if (clientMode === "spectator") {
    return (
      <CatanClient
        matchID={matchID}
        playerID={null}
        matchMetadata={match?.players ?? []}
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
      playerNameReadOnly={playerNameReadOnly}
      playerID={playerID}
      isLoadingMatch={isLoadingMatch}
      joinPending={joinPending}
      error={error || matchError}
      onPlayerNameChange={setPlayerName}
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
