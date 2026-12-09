"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Button } from "../../../ui/Button";
import { Dialog } from "../../../ui/Dialog";
import { AccountPlaceholder, SiteAccountMenu } from "../../account/SiteAccountMenu";
import { useSiteAccount } from "../../account/useSiteAccount";
import { LobbyBrowser } from "./LobbyBrowser";
import { OpeningLobbyRoom } from "./OpeningLobbyRoom";
import { useLobbyCreation } from "./useLobbyCreation";

const LIST_REFRESH_MS = 5000;
const EMPTY_LISTS = { open: [], live: [] };

export function LobbyBrowserClient({ initialAccount, initialLists }) {
  const router = useRouter();
  const account = useSiteAccount({ initialAccount, refreshOnChange: true });
  const accountControl = initialAccount !== undefined || account.accountReady || account.hasIdentity
    ? <SiteAccountMenu account={account} /> : <AccountPlaceholder />;
  const notice = useSearchParams().get("notice");
  const kicked = notice === "kicked" || notice === "final-kick";
  const dismissNotice = () => {
    const url = new URL(window.location.href);
    url.searchParams.delete("notice");
    window.history.replaceState(null, "", url);
  };
  const [lists, setLists] = useState(initialLists ?? EMPTY_LISTS);
  const [listsLoaded, setListsLoaded] = useState(Boolean(initialLists));
  const [listError, setListError] = useState("");
  const [retrying, setRetrying] = useState(false);
  const { creation, open, back } = useLobbyCreation("public");

  const refreshLists = useCallback(async () => {
    try {
      const response = await fetch("/api/lobbies", { cache: "no-store" });
      const body = await response.json().catch(() => null);
      if (!response.ok) throw new Error(body?.error || "Failed to load lobbies.");
      setLists({ open: body?.open ?? [], live: body?.live ?? [] });
      setListsLoaded(true);
      setListError("");
    } catch (err) {
      setListError(err?.message || "Failed to load lobbies.");
    }
  }, []);

  useEffect(() => {
    void refreshLists();
    const interval = setInterval(refreshLists, LIST_REFRESH_MS);
    return () => clearInterval(interval);
  }, [refreshLists]);

  const retry = async () => {
    setRetrying(true);
    await refreshLists();
    setRetrying(false);
  };

  if (creation) {
    return <OpeningLobbyRoom creation={creation} visibility="public" account={account.account} accountControl={accountControl}
      onRetry={open} onBack={back} />;
  }

  return (
    <>
      <LobbyBrowser
        accountControl={accountControl}
        lists={lists}
        listsLoaded={listsLoaded}
        listError={listError}
        retrying={retrying}
        onCreate={open}
        onRetry={retry}
        onOpenLobby={(lobby, kind) => router.push(kind === "live" && lobby.gameMatchID ? `/g/${lobby.gameMatchID}` : lobby.lobbyUrl)}
      />
      <Dialog open={kicked} title="You were kicked from the lobby"
        description={notice === "final-kick" ? "This was your second kick. You can’t rejoin this lobby." : "You can use the invite to rejoin once."}
        onOpenChange={(open) => { if (!open) dismissNotice(); }}
        actions={<Button onClick={dismissNotice}>Got it</Button>} />
    </>
  );
}
