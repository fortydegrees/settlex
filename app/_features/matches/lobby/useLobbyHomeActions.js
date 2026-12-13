"use client";
import { writeBrowserStorage } from "../../../../lib/client/browserStorage.js";

import { useCallback, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useMatchAlerts } from "../alerts/useMatchAlerts.js";
import { useLobbyCreation } from "./useLobbyCreation";
import { usePublicMatchmaking } from "../matchmaking/usePublicMatchmaking";
import {
  getCredentialsStorageKey,
  writeLastActiveMatch
} from "../session/activeMatchStorage";
import {
  appRequest,
  runAccountEstablishedLifecycle,
  runAccountSignOutLifecycle,
  useSiteAccount
} from "../../account/useSiteAccount";

export { runAccountEstablishedLifecycle, runAccountSignOutLifecycle };

export const SETTLEGRAPH_BOT_KEY = "settlegraph-v2";

export function commitGameStartNavigation({
  created,
  account,
  persistJoinedSeat,
  markGameStart,
  navigate,
} = {}) {
  const matchID = created?.matchID;
  if (!matchID) throw new Error("Create succeeded but returned no matchID.");
  if (!created?.playerCredentials) {
    throw new Error("Create succeeded but returned no credentials.");
  }

  const playerID = String(created?.playerID ?? "0");
  persistJoinedSeat({
    matchID,
    playerID,
    credentials: created.playerCredentials,
    playerName: account?.currentUsername,
  });

  try {
    markGameStart?.(matchID, { player: account?.avatarColor });
  } catch (err) {
    /* The board-ready audio marker must never block navigation. */
  }

  navigate(`/g/${matchID}`);
  return matchID;
}

// The homepage's play actions (Play Online, Play a Friend, Play vs Bot) on top
// of the shared site account, which also drives the homepage header's account
// control (`siteAccount`).
export function useLobbyHomeActions({
  initialAccount = null,
  onGameStartTransition = null
} = {}) {
  const router = useRouter();
  const { requestAnnouncement } = useMatchAlerts();
  const resetSearchRef = useRef(null);
  const account = useSiteAccount({
    initialAccount,
    onSignedOut: () => resetSearchRef.current?.()
  });
  const { ensureGeneratedGuestAccount, setError } = account;
  const friendLobby = useLobbyCreation("private");
  const [activeActionId, setActiveActionId] = useState(null);
  const [isGameNavigationPending, startGameNavigation] = useTransition();

  const persistJoinedSeat = useCallback(
    ({ matchID, playerID, credentials, playerName: nextPlayerName }) => {
      if (!credentials) return;

      try {
        writeBrowserStorage(window.localStorage,
          getCredentialsStorageKey({ matchID, playerID }),
          credentials
        );
        writeLastActiveMatch(window.localStorage, {
          matchID,
          playerID: String(playerID),
          playerName:
            nextPlayerName ??
            account.account?.currentUsername ??
            account.identity.name
        });
      } catch (err) {
        /* ignore */
      }
    },
    [account.account, account.identity.name]
  );

  const {
    searchState,
    searchElapsedSeconds,
    isSearchCancelPending,
    play,
    cancelSearch,
    resetSearchAfterSignOut,
  } = usePublicMatchmaking({
    request: appRequest,
    onRankedAccountRequired: account.actions.openRankedEntry,
    currentAccount: account.account,
    persistJoinedSeat,
    commitGameStartNavigation,
    requestAnnouncement,
    onGameStartTransition,
    setError,
    setActiveActionId
  });
  resetSearchRef.current = resetSearchAfterSignOut;

  const playAgainstBot = useCallback(async (botKey = SETTLEGRAPH_BOT_KEY) => {
    setError("");
    setActiveActionId("bot-v2");

    try {
      const current = await ensureGeneratedGuestAccount();
      if (!current?.id) {
        throw new Error("Pick a username first.");
      }

      const created = await appRequest({
        route: "/api/matches/create",
        init: {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ modeId: "duel", opponentType: "bot", botKey })
        }
      });

      commitGameStartNavigation({
        created,
        account: current,
        persistJoinedSeat,
        markGameStart: (matchID, colors) => onGameStartTransition?.(matchID, colors, "bot"),
        navigate: (href) => startGameNavigation(() => {
          router.push(href);
          setActiveActionId(null);
        }),
      });
    } catch (err) {
      setError(err?.message || "Failed to start bot match.");
      setActiveActionId(null);
    }
  }, [ensureGeneratedGuestAccount, onGameStartTransition, persistJoinedSeat, router, setError, startGameNavigation]);

  return {
    siteAccount: account,
    friendLobby,
    account: account.account,
    accountReady: account.accountReady,
    error: account.error,
    hasIdentity: account.hasIdentity,
    identity: account.identity,
    isBusy: Boolean(account.signingOut || searchState || activeActionId || isGameNavigationPending),
    activeActionId,
    showIdentity: account.showIdentity,
    entryModal: account.entryModal,
    searchState,
    searchElapsedSeconds,
    isSearchCancelPending,
    createdNewPublicDuel: Boolean(searchState?.createdNewPublicDuel),
    authOptions: account.authOptions,
    actions: {
      ...account.actions,
      playOnline: () => {
        if (account.account?.status === "claimed") return play(account.account);
        account.actions.openRankedEntry(play);
      },
      playFriend: friendLobby.open,
      playBot: playAgainstBot
    },
    overlays: {
      ...account.overlays,
      cancelSearch
    }
  };
}
