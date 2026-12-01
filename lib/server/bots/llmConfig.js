// Server-side configuration. Only listLlmOpponents' return value goes to web clients.
import { createHmac, timingSafeEqual } from "node:crypto";

const PROVIDER_ENV = new Map([["openai", "OPENAI_API_KEY"], ["anthropic", "ANTHROPIC_API_KEY"]]);
export const isLlmBotKey = (key) => typeof key === "string" && key.startsWith("llm:");

function configuredProfiles(env) {
  let profiles;
  try {
    profiles = JSON.parse(env.SETTLEHEX_LLM_OPPONENTS ?? "[]");
  } catch {
    return [];
  }
  if (!Array.isArray(profiles)) return [];
  const result = new Map();
  for (const profile of profiles) {
    const { provider, model, displayName } = profile ?? {};
    if (!PROVIDER_ENV.has(provider) || typeof model !== "string" || !/^[a-zA-Z0-9._-]{1,120}$/.test(model)) continue;
    if (typeof displayName !== "string" || !displayName.trim() || displayName.length > 48) continue;
    const key = `llm:${provider}:${model}`;
    const reasoningEffort = profile.reasoningEffort;
    if (reasoningEffort !== undefined && (provider !== "openai" || !["low", "medium", "high"].includes(reasoningEffort))) continue;
    result.set(key, { key, provider, model, displayName: displayName.trim(), ...(reasoningEffort ? { reasoningEffort } : {}),
      ...(profile.tableTalkStyle === "exhibition" ? { tableTalkStyle: "exhibition" } : {}) });
  }
  return [...result.values()];
}

const hasSigningSecret = (env) => Buffer.byteLength(env.SETTLEHEX_LLM_SEAT_SECRET ?? "") >= 32;

export function getLlmBotProfile(botKey, env = process.env) {
  return configuredProfiles(env).find(({ key }) => key === botKey) ?? null;
}

export function listLlmOpponents(accountId, env = process.env) {
  if (env.NODE_ENV === "production") return [];
  const allowed = (env.SETTLEHEX_LLM_ACCOUNT_IDS ?? "").split(",").map((id) => id.trim());
  if (!accountId || !hasSigningSecret(env) || !allowed.includes(accountId)) return [];
  return configuredProfiles(env).map(({ key, displayName }) => ({ key, displayName }));
}

export function canPlayLlm(accountId, botKey, env = process.env) {
  return listLlmOpponents(accountId, env).some(({ key }) => botKey === key);
}

export function getLlmBotConfig(botKey, env = process.env) {
  const profile = getLlmBotProfile(botKey, env);
  const apiKey = profile && env[PROVIDER_ENV.get(profile.provider)]?.trim();
  return apiKey ? { ...profile, apiKey } : null;
}

export function signLlmSeat({ matchID, playerID, botKey, accountId }, env = process.env) {
  if (!hasSigningSecret(env)) throw new Error("Missing LLM seat signing secret");
  if (!matchID || playerID == null || !isLlmBotKey(botKey) || !accountId) throw new Error("Incomplete LLM seat");
  return createHmac("sha256", env.SETTLEHEX_LLM_SEAT_SECRET)
    .update(JSON.stringify([String(matchID), String(playerID), botKey, accountId]))
    .digest("hex");
}

export function isValidLlmSeat(seat, signature, env = process.env) {
  if (!hasSigningSecret(env) || !seat.matchID || seat.playerID == null || !seat.accountId || !isLlmBotKey(seat.botKey) ||
      typeof signature !== "string" || !/^[0-9a-f]{64}$/.test(signature)) return false;
  return timingSafeEqual(Buffer.from(signature, "hex"), Buffer.from(signLlmSeat(seat, env), "hex"));
}
