"use client";

import { authClient } from "../../../../lib/client/authClient";
import { readBrowserStorage } from "../../../../lib/client/browserStorage.js";
import { provisionFriendChallengeGuestIdentity } from "../room/friendChallengeClient";

const readStored = (key, fallback) => {
  try {
    return readBrowserStorage(window.localStorage, key) || fallback;
  } catch {
    return fallback;
  }
};

const requestJson = async (route, init) => {
  const response = await fetch(route, init);
  const details = await response.json().catch(() => null);
  if (!response.ok) throw Object.assign(new Error(details?.error || `HTTP ${response.status}`), { status: response.status });
  return details;
};

export const loadLobbyAccount = () => requestJson("/api/account/me");

// Signed-in players keep their account; a visitor becomes a guest under the
// username they typed, exactly as joining a match link does.
export function ensureLobbyIdentity({ username }) {
  return provisionFriendChallengeGuestIdentity({
    loadCurrentAccount: loadLobbyAccount,
    ensureAnonymousSession: async () => {
      const current = await authClient.getSession();
      if (current?.data?.user?.id) return current.data;
      const created = await authClient.signIn.anonymous();
      if (created?.error || !created?.data?.user?.id) {
        throw new Error(created?.error?.message || "Failed to start guest session.");
      }
      return created.data;
    },
    upsertGuestIdentity: () => {
      const name = String(username ?? "").trim();
      if (!name) throw new Error("Pick a username first.");
      return requestJson("/api/account/guest", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          username: name,
          avatarEmoji: readStored("settlehex:lobby:playerEmoji", "😀"),
          avatarColor: readStored("settlehex:lobby:playerColor", "royal"),
        }),
      });
    },
  });
}
