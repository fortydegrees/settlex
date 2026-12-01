import { isMatchId } from "../../shared/matchIdentifiers.js";

export const invalidMatchRequest = message => Object.assign(new Error(message), { status: 400 });

export function requireMatchID(value) {
  if (!isMatchId(value)) throw invalidMatchRequest("Invalid match ID.");
  return value;
}

export function requirePlayerID(value) {
  if (typeof value !== "number" && typeof value !== "string") throw invalidMatchRequest("Invalid player ID.");
  const playerID = String(value);
  if (!/^[0-3]$/.test(playerID)) throw invalidMatchRequest("Invalid player ID.");
  return playerID;
}

export async function readMatchRequestBody(request) {
  let payload;
  try {
    payload = await request.json();
  } catch {
    throw invalidMatchRequest("A JSON object is required.");
  }
  if (payload === null || typeof payload !== "object" || Array.isArray(payload)) {
    throw invalidMatchRequest("A JSON object is required.");
  }
  return payload;
}
