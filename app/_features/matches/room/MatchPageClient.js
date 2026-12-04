"use client";
import { readBrowserStorage, writeBrowserStorage, removeBrowserStorage } from "../../../../lib/client/browserStorage.js";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Client } from "boardgame.io/react";
import { SocketIO } from "boardgame.io/multiplayer";
import { authClient } from "../../../../lib/client/authClient";
import { getMatchSetupData, isFriendChallengeMatch } from "../../../../lib/server/matches/matchSetupData.js";
import { Catan } from "../../../../lib/game-runtime/Game";
import { PostgameGameBoard } from "../../replay/PostgameGameBoard";
import { InterruptedDuelRecovery } from "./InterruptedDuelRecovery";
import { LiveMatchLoadingShell } from "./LiveMatchLoadingShell";
import { OpenMatchRoom } from "./OpenMatchRoom";
import { Button } from "../../../ui/Button";
import { PageFrame } from "../../../ui/PageFrame";
import { SiteAccountControl } from "../../account/SiteAccountMenu";
import { PageState } from "../../../ui/PageState";
import { provisionGuestIdentity } from "../session/provisionGuestIdentity";
import {
  clearLastActiveMatch,
  getCredentialsStorageKey,
  readLastActiveMatch,
  writeLastActiveMatch
} from "../session/activeMatchStorage";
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

  const [playerName, setPlayerName] = useState("");
  const [playerNameReadOnly, setPlayerNameReadOnly] = useState(false);
  const [match, setMatch] = useState(() => normalizeMatch(initialLiveMatch));
  const [isLoadingMatch, setIsLoadingMatch] = useState(false);
  const [error, setError] = useState("");
  const [matchError, setMatchError] = useState("");

  const [playerID, setPlayerID] = useState(initialPlayerID ?? "");
  const [credentials, setCredentials] = useState(initialCredentials ?? null);
  const [joinPending, setJoinPending] = useState(false);
  const [recoveryPending, setRecoveryPending] = useState(false);
  const [spectatorMode, setSpectatorMode] = useState(false);

  const gameServer = useMemo(() => getGameServerOrigin(), []);
  const CatanClient = useMemo(() => {
    return Client({
      game: Catan,
      board: PostgameGameBoard,
      multiplayer: SocketIO({ server: gameServer }),
      loading: LiveMatchLoadingShell,
      debug: false,
    });
  }, [gameServer]);
  const { refresh: refreshMatch, cancel: cancelMatchRefresh } = useMemo(() =>
    createMatchRoomRefresh({
      loadMatch: (signal) => appRequest({ route: `/api/matches/${matchID}`, init: { signal } }),
      onMatch: (data) => setMatch(normalizeMatch(data)),
      onLoading: setIsLoadingMatch,
      onError: setMatchError,
    }),
  [matchID]);
  useEffect(() => cancelMatchRefresh, [cancelMatchRefresh]);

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

    return provisionGuestIdentity({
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
        playerID={playerID}
        credentials={credentials}
        matchMetadata={match?.players ?? []}
        isPublicMatchmaking={getMatchSetupData(match)?.matchKind === "public"}
      />
    );
  }

  if (clientMode === "spectator") {
    return (
      <CatanClient
        matchID={matchID}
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
