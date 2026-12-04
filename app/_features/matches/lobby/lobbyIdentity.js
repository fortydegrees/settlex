"use client";

import { authClient } from "../../../../lib/client/authClient";
import { readBrowserStorage } from "../../../../lib/client/browserStorage.js";
import { buildSuggestedGuestIdentity } from "../../account/playerIdentityStorage";
import { provisionGuestIdentity } from "../session/provisionGuestIdentity";
import { notifyAccountChanged } from "../../account/accountEvents";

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
// username they typed, exactly as joining a match link does. With
// `generateName`, a visitor who typed nothing gets a generated guest name,
// as Play a Friend gives them on the homepage.
export async function ensureLobbyIdentity({ username, generateName = false }) {
  let created = false;
  const identity = await provisionGuestIdentity({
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
      created = true;
      const typed = String(username ?? "").trim();
      const suggested = !typed && generateName ? buildSuggestedGuestIdentity() : null;
      if (!typed && !suggested) throw new Error("Pick a username first.");
      return requestJson("/api/account/guest", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          username: typed || suggested.name,
          ...(suggested ? { usernameSource: "generated" } : {}),
          avatarEmoji: suggested?.emoji ?? readStored("settlehex:lobby:playerEmoji", "😀"),
          avatarColor: suggested?.color ?? readStored("settlehex:lobby:playerColor", "royal"),
        }),
      });
    },
  });
  // A new guest shows in the site header straight away.
  if (created) notifyAccountChanged();
  return identity;
}
