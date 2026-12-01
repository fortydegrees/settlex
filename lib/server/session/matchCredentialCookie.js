import { Buffer } from "node:buffer";
import { cookies } from "next/headers";
import { shouldUseSecureCookies } from "./cookieNames.js";

export const MATCH_CREDENTIAL_MAX_AGE_SECONDS = 60 * 60 * 24 * 30;
const MATCH_CREDENTIAL_COOKIE_PREFIX = "settlehex_match_cred_";

const encodeCookieToken = (value) =>
  Buffer.from(String(value ?? ""), "utf8").toString("base64url");

const serializeCookie = ({ name, value, path, maxAge, secure }) => {
  const parts = [
    `${name}=${value}`,
    `Path=${path}`,
    "HttpOnly",
    "SameSite=Lax",
    `Max-Age=${maxAge}`,
  ];

  if (secure) {
    parts.push("Secure");
  }

  return parts.join("; ");
};

export const getMatchCredentialCookieName = ({ matchID, playerID }) =>
  `${MATCH_CREDENTIAL_COOKIE_PREFIX}${encodeCookieToken(matchID)}_${encodeCookieToken(playerID)}`;

const updateMatchCredentialCookie = (response, { matchID, playerID, credentials }, maxAge) => {
  const name = getMatchCredentialCookieName({ matchID, playerID });
  const secure = shouldUseSecureCookies();
  // Existing clients can have the original site-wide cookie for this seat.
  response.headers.append("Set-Cookie", serializeCookie({ name, value: "", path: "/", maxAge: 0, secure }));
  response.headers.append("Set-Cookie", serializeCookie({
    name, value: credentials, path: `/g/${encodeURIComponent(matchID)}`, maxAge, secure,
  }));
  return response;
};

export const writeMatchCredentialCookie = (response, seat = {}) => {
  if (!response || !seat.matchID || seat.playerID == null || !seat.credentials) return response;
  return updateMatchCredentialCookie(response, seat, MATCH_CREDENTIAL_MAX_AGE_SECONDS);
};

export const clearMatchCredentialCookie = (response, seat = {}) => {
  if (!response || !seat.matchID || seat.playerID == null) return response;
  return updateMatchCredentialCookie(response, { ...seat, credentials: "" }, 0);
};

export const readMatchCredentialCookie = async ({
  matchID,
  playerID,
  cookieStore = cookies(),
} = {}) => {
  if (!matchID || playerID == null) {
    return null;
  }

  const resolvedCookieStore = await cookieStore;
  return (
    resolvedCookieStore
      ?.get?.(getMatchCredentialCookieName({ matchID, playerID }))
      ?.value ?? null
  );
};
