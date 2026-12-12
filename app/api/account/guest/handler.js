import { NextResponse } from "next/server";
import { createGuestAccount } from "../../../../lib/server/accounts/createGuestAccount.js";
import { updateGuestIdentity } from "../../../../lib/server/accounts/updateGuestIdentity.js";
import { getPool } from "../../../../lib/server/db/getPool.js";
import { getCurrentPlayer } from "../../../../lib/server/players/getCurrentPlayer.js";
import { isNumberedGuestUsername } from "../../../../lib/shared/guestUsername.js";
import { GUEST_AVATAR_EMOJI } from "../../../../lib/shared/playerIdentity.js";

const toErrorResponse = (error) => {
  const status = error?.status ?? 500;
  const message = status >= 500 ? "Failed to persist account profile." : error.message;
  return NextResponse.json({ error: message }, { status });
};

const unauthorized = () => NextResponse.json(
  { error: "Sign in or start a guest session first." },
  { status: 401 }
);

export const createAccountGuestRoute =
  ({ pool, generateUsername, auth } = {}) =>
  async (request) => {
    try {
      const resolvedPool = pool ?? getPool();
      const loadCurrent = () => getCurrentPlayer({ auth, pool: resolvedPool, headers: request.headers });
      const current = await loadCurrent();
      if (!current?.user?.id) return unauthorized();
      if (current.account) return NextResponse.json({ account: current.account });

      try {
        const { account } = await createGuestAccount({
          pool: resolvedPool,
          accountId: current.user.id,
          status: current.user.isAnonymous ? "guest" : "claimed",
          username: current.user.isAnonymous && isNumberedGuestUsername(current.user.name) ? current.user.name : undefined,
          usernameSource: "generated",
          generateUsername,
          avatarEmoji: current.user.isAnonymous ? GUEST_AVATAR_EMOJI : "😀",
          avatarColor: "royal",
        });
        return NextResponse.json({ account });
      } catch (error) {
        // A second request for the same session may have created the profile.
        if (error?.code === "23505" && error.constraint === "accounts_pkey") {
          const existing = await loadCurrent();
          if (existing?.account) return NextResponse.json({ account: existing.account });
        }
        throw error;
      }
    } catch (error) {
      return toErrorResponse(error);
    }
  };

export const createAccountProfileUpdateRoute =
  ({ pool, auth } = {}) =>
  async (request) => {
    try {
      const resolvedPool = pool ?? getPool();
      const current = await getCurrentPlayer({ auth, pool: resolvedPool, headers: request.headers });
      if (!current?.user?.id) return unauthorized();
      if (current.user.isAnonymous || current.account?.status !== "claimed") {
        return NextResponse.json({ error: "Sign up to edit your profile." }, { status: 403 });
      }
      const { username, avatarEmoji, avatarColor } = await request.json();
      const { account } = await updateGuestIdentity({
        pool: resolvedPool,
        accountId: current.account.id,
        username,
        avatarEmoji,
        avatarColor,
      });
      return NextResponse.json({ account });
    } catch (error) {
      return toErrorResponse(error);
    }
  };

export const POST = createAccountGuestRoute();
export const PATCH = createAccountProfileUpdateRoute();
