import { NextResponse } from "next/server";

export const rankedAccountRequired = (account) => NextResponse.json(
  { code: "RANKED_ACCOUNT_REQUIRED", error: "Sign in or create an account to play ranked 1v1." },
  { status: account ? 403 : 401 },
);
