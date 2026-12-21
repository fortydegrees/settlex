import { NextResponse } from "next/server";

export const rankedAccountRequired = (account) => NextResponse.json(
  { code: "RANKED_ACCOUNT_REQUIRED", error: "Log in to play ranked." },
  { status: account ? 403 : 401 },
);
