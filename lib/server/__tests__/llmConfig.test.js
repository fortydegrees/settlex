import { describe, expect, it } from "vitest";
import { canPlayLlm, getLlmBotConfig, isValidLlmSeat, listLlmOpponents, signLlmSeat } from "../bots/llmConfig.js";

const profile = { provider: "openai", model: "model-one", displayName: "Opponent One" };
const botKey = "llm:openai:model-one";
const env = {
  SETTLEHEX_LLM_OPPONENTS: JSON.stringify([profile]),
  SETTLEHEX_LLM_ACCOUNT_IDS: "alice, bob",
  SETTLEHEX_LLM_SEAT_SECRET: "x".repeat(32),
};
const seat = { matchID: "match", playerID: "1", botKey, accountId: "alice" };

describe("private LLM seats", () => {
  it("keeps the exhibition style in the controller config", () => {
    const settings = { ...env, OPENAI_API_KEY: "fixture",
      SETTLEHEX_LLM_OPPONENTS: JSON.stringify([{ ...profile, tableTalkStyle: "exhibition" }]) };
    expect(getLlmBotConfig(botKey, settings).tableTalkStyle).toBe("exhibition");
    expect(listLlmOpponents("alice", settings)).toEqual([{ key: botKey, displayName: profile.displayName }]);
  });

  it("lists only configured profiles for an allowed account, without exposing provider credentials", () => {
    expect(listLlmOpponents("alice", env)).toEqual([{ key: botKey, displayName: "Opponent One" }]);
    expect(listLlmOpponents("ali", env)).toEqual([]);
    expect(listLlmOpponents(null, env)).toEqual([]);
    expect(canPlayLlm("bob", "llm:openai:other-model", env)).toBe(false);
    expect(getLlmBotConfig(botKey, env)).toBeNull();
    expect(getLlmBotConfig(botKey, { ...env, OPENAI_API_KEY: "fixture" })).toMatchObject({ ...profile, apiKey: "fixture" });
  });

  it("disables the private feature for missing signing material or malformed configuration", () => {
    expect(listLlmOpponents("alice", { ...env, SETTLEHEX_LLM_SEAT_SECRET: "" })).toEqual([]);
    expect(listLlmOpponents("alice", { ...env, SETTLEHEX_LLM_OPPONENTS: "invalid" })).toEqual([]);
    expect(canPlayLlm("alice", botKey, {})).toBe(false);
  });

  it("keeps hosted opponents unavailable in production even when configured", () => {
    const production = { ...env, NODE_ENV: "production" };
    expect(listLlmOpponents("alice", production)).toEqual([]);
    expect(canPlayLlm("alice", botKey, production)).toBe(false);
  });

  it("binds a controller to one match, seat, model and owner", () => {
    const signature = signLlmSeat(seat, env);
    expect(isValidLlmSeat(seat, signature, env)).toBe(true);
    for (const [key, value] of Object.entries({ matchID: "another", playerID: "2", botKey: "llm:openai:other", accountId: "bob" })) {
      expect(isValidLlmSeat({ ...seat, [key]: value }, signature, env)).toBe(false);
    }
    expect(isValidLlmSeat(seat, null, env)).toBe(false);
    expect(isValidLlmSeat(seat, signature, {})).toBe(false);
  });
});
