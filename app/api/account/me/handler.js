import { NextResponse } from "next/server";
import { getSessionAccount } from "../../../../lib/server/accounts/getSessionAccount.js";
import { getPool } from "../../../../lib/server/db/getPool.js";

export const createAccountMeRoute =
  ({ pool, auth } = {}) =>
  async (request) => {
    const resolvedPool = pool ?? getPool();
    const sessionAccount = await getSessionAccount({
      auth,
      pool: resolvedPool,
      headers: request.headers,
    });

    // The sign-in email, for the owner's own account page. Guests (anonymous
    // sessions) have only a placeholder address, so they get none.
    const user = sessionAccount?.user;
    const email = user && !user.isAnonymous && user.email ? user.email : null;

    return NextResponse.json({
      account: sessionAccount?.account ?? null,
      email,
    });
  };

export const GET = createAccountMeRoute();
