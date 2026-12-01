import { describe, expect, it, vi } from "vitest";
import { requestLlmChoice } from "../bots/llm/provider.js";

const decision = {
  board: { tiles: [{ id: "0", number: 6 }] },
  position: { stage: "setup:settlement1" },
  choices: [{ id: "A1", label: "Build at 0" }, { id: "A2", label: "Build at 1" }]
};
const choiceText = JSON.stringify({ choice: "A2" });
const openAIResponse = {
  object: "response",
  status: "completed",
  output: [
    { type: "reasoning", summary: [] },
    {
      type: "message",
      role: "assistant",
      status: "completed",
      content: [{ type: "output_text", text: choiceText, annotations: [] }]
    }
  ],
  usage: { input_tokens: 81, output_tokens: 42 }
};
const anthropicResponse = {
  type: "message",
  role: "assistant",
  stop_reason: "end_turn",
  content: [{ type: "text", text: choiceText }],
  usage: {
    input_tokens: 75,
    cache_creation_input_tokens: 0,
    cache_read_input_tokens: 16,
    output_tokens: 12
  }
};

function mockResponse(body, options) {
  return vi.fn(async () => Response.json(body, options));
}

describe("requestLlmChoice", () => {
  it.each(["medium", "high"])("gives %s-effort Sol room to finish and caches its static board", async reasoningEffort => {
    const fetchImpl = mockResponse(openAIResponse);
    await requestLlmChoice({ provider: "openai", model: "gpt-6.2-sol", reasoningEffort }, decision, { fetchImpl });
    const payload = JSON.parse(fetchImpl.mock.calls[0][1].body);
    expect(payload.max_output_tokens).toBe(4096);
    expect(payload.input[0].content[0].prompt_cache_breakpoint).toEqual({ mode: "explicit" });
  });

  it("uses the pinned Responses endpoint and parses the raw assistant message", async () => {
    const fetchImpl = mockResponse(openAIResponse);
    await expect(requestLlmChoice(
      { provider: "openai", model: "gpt-6-luna", reasoningEffort: "low", apiKey: "openai-fixture" },
      decision,
      { fetchImpl }
    )).resolves.toEqual({ choiceID: "A2", usage: { inputTokens: 81, outputTokens: 42 } });
    expect(fetchImpl).toHaveBeenCalledTimes(1);
    const [[url, request]] = fetchImpl.mock.calls;
    const payload = JSON.parse(request.body);
    expect(url).toBe("https://api.openai.com/v1/responses");
    expect(request).toMatchObject({
      method: "POST",
      redirect: "error",
      headers: { Authorization: "Bearer openai-fixture" }
    });
    expect(payload).toMatchObject({
      model: "gpt-6-luna",
      reasoning: { effort: "low" },
      store: false,
      text: { format: { type: "json_schema", strict: true } }
    });
    expect(payload.input).toEqual([{
      role: "user",
      content: [
        { type: "input_text", text: JSON.stringify({ board: decision.board }), prompt_cache_breakpoint: { mode: "explicit" } },
        { type: "input_text", text: JSON.stringify({ position: decision.position, choices: [["A1", "Build at 0"], ["A2", "Build at 1"]] }) },
      ],
    }]);
    expect(payload.max_output_tokens).toBeGreaterThan(0);
    expect(payload.max_output_tokens).toBeLessThanOrEqual(1024);
    expect(request.body).not.toContain("openai-fixture");
  });

  it("uses the pinned Messages endpoint and accounts for cached input tokens", async () => {
    const fetchImpl = mockResponse(anthropicResponse);
    await expect(requestLlmChoice(
      { provider: "anthropic", model: "claude-haiku-4-5", apiKey: "anthropic-fixture" },
      decision,
      { fetchImpl }
    )).resolves.toEqual({ choiceID: "A2", usage: { inputTokens: 91, outputTokens: 12 } });
    const [[url, request]] = fetchImpl.mock.calls;
    const payload = JSON.parse(request.body);
    expect(url).toBe("https://api.anthropic.com/v1/messages");
    expect(request).toMatchObject({
      method: "POST",
      redirect: "error",
      headers: { "x-api-key": "anthropic-fixture", "anthropic-version": "2026-10-21" }
    });
    expect(payload).toMatchObject({
      model: "claude-haiku-4-5",
      output_config: { format: { type: "json_schema" } },
      messages: [{ role: "user" }]
    });
    expect(JSON.parse(payload.messages[0].content).choices).toEqual([
      ["A1", "Build at 0"], ["A2", "Build at 1"]
    ]);
    expect(payload.max_tokens).toBeGreaterThan(0);
    expect(payload.max_tokens).toBeLessThanOrEqual(1024);
    expect(request.body).not.toContain("anthropic-fixture");
  });

  it.each([
    ["openai", { ...openAIResponse, status: "incomplete" }],
    ["anthropic", { ...anthropicResponse, stop_reason: "max_tokens" }],
    ["anthropic", { ...anthropicResponse, stop_reason: "refusal" }]
  ])("rejects a response from %s that did not finish normally", async (provider, body) => {
    await expect(requestLlmChoice({ provider, model: "fixture", apiKey: "secret" }, decision, {
      fetchImpl: mockResponse(body)
    })).rejects.toMatchObject({ code: "invalid-response" });
  });

  it.each([
    "A2",
    "{\"choice\":2}",
    "{\"choice\":\"A2\",\"move\":\"forged\"}",
    "Model commentary\n{\"choice\":\"A2\"}"
  ])("rejects output outside the single-choice JSON contract", async (text) => {
    const body = { ...anthropicResponse, content: [{ type: "text", text }] };
    await expect(requestLlmChoice(
      { provider: "anthropic", model: "fixture", apiKey: "secret" },
      decision,
      { fetchImpl: mockResponse(body) }
    )).rejects.toMatchObject({ code: "invalid-response" });
  });

  it("sanitizes HTTP errors without reading the provider error body", async () => {
    const json = vi.fn(async () => { throw new Error("provider echoed a secret"); });
    const fetchImpl = vi.fn(async () => ({ ok: false, status: 429, json }));
    await expect(requestLlmChoice(
      { provider: "openai", model: "fixture", apiKey: "secret" },
      decision,
      { fetchImpl }
    )).rejects.toMatchObject({ code: "http-error", status: 429 });
    expect(json).not.toHaveBeenCalled();
  });

  it("caps the response body before parsing", async () => {
    const fetchImpl = vi.fn(async () => new Response(" ".repeat(70_000)));
    await expect(requestLlmChoice(
      { provider: "openai", model: "fixture", apiKey: "secret" },
      decision,
      { fetchImpl }
    )).rejects.toMatchObject({ code: "response-too-large" });
  });

  it("passes a deadline to the underlying fetch", async () => {
    const fetchImpl = vi.fn((url, { signal }) => new Promise((resolve, reject) => {
      signal.addEventListener("abort", () => reject(signal.reason), { once: true });
    }));
    await expect(requestLlmChoice(
      { provider: "openai", model: "fixture", apiKey: "secret" },
      decision,
      { fetchImpl, timeoutMs: 5 }
    )).rejects.toMatchObject({ code: "timeout" });
  });
});

const openingDecision = {
  board: { edgeIds: ["0,2", "0,3", "5,8"] },
  position: { stage: "settlement" },
  opening: { maxPairs: 2, sites: [[0, [2, 3]], [5, [8]]] }
};
const openingPair = { node: 0, roadTo: 3 };

function structuredResponse(provider, text) {
  if (provider === "openai") {
    return {
      ...openAIResponse,
      output: [
        openAIResponse.output[0],
        { ...openAIResponse.output[1], content: [{ type: "output_text", text, annotations: [] }] }
      ]
    };
  }
  return { ...anthropicResponse, content: [{ type: "text", text }] };
}

describe("strict scalar choices", () => {
  it.each(["openai", "anthropic"])("sends only offered IDs as enum values to %s", async (provider) => {
    const small = ["A1", "A2"];
    const wide = Array.from({ length: 72 }, (_, index) => `A${index + 1}`);
    const menus = [small, wide, ["second", "first", "third"], small];
    const schemas = [];
    for (const [index, ids] of menus.entries()) {
      const choice = ids.at(-1);
      const fetchImpl = mockResponse(structuredResponse(provider, JSON.stringify({ choice })));
      const choices = ids.map(id => ({ id, label: `Position ${index} choice ${id}` }));
      await expect(requestLlmChoice({ provider, model: "fixture", apiKey: "secret" }, { ...decision, choices }, {
        fetchImpl
      })).resolves.toMatchObject({ choiceID: choice });

      const [[, request]] = fetchImpl.mock.calls;
      const payload = JSON.parse(request.body);
      const format = provider === "openai" ? payload.text.format : payload.output_config.format;
      expect(format.type).toBe("json_schema");
      if (provider === "openai") expect(format.strict).toBe(true);
      expect(format.schema).toEqual({
        type: "object",
        properties: { choice: { type: "string", enum: ids } },
        required: ["choice"],
        additionalProperties: false
      });
      schemas.push(format.schema);
    }
    expect(schemas.at(-1)).toEqual(schemas[0]);
  });

  it.each(["openai", "anthropic"])("rejects a completed %s response with an unlisted ID", async (provider) => {
    for (const choice of [" ", "A3", "a1"]) {
      const fetchImpl = mockResponse(structuredResponse(provider, JSON.stringify({ choice })));
      await expect(requestLlmChoice({ provider, model: "fixture", apiKey: "secret" }, decision, {
        fetchImpl
      })).rejects.toMatchObject({
        code: "invalid-response",
        usage: provider === "openai" ? { inputTokens: 81, outputTokens: 42 } : { inputTokens: 91, outputTokens: 12 }
      });
      expect(fetchImpl).toHaveBeenCalledTimes(1);
    }
  });

  it.each(["openai", "anthropic"])("skips transport to %s for an empty or malformed choice menu", async (provider) => {
    const fetchImpl = vi.fn();
    for (const choices of [[], [{ id: " ", label: "Invalid choice" }], [decision.choices[0], decision.choices[0]]]) {
      await expect(requestLlmChoice({ provider, model: "fixture", apiKey: "secret" }, { ...decision, choices }, {
        fetchImpl
      })).rejects.toMatchObject({ code: "invalid-state" });
    }
    expect(fetchImpl).not.toHaveBeenCalled();
  });
});

describe("requestLlmChoice opening placements", () => {
  it.each(["openai", "anthropic"])("uses a structured placement schema with %s", async (provider) => {
    const placements = [openingPair, { node: 5, roadTo: 8 }];
    const fetchImpl = mockResponse(structuredResponse(provider, JSON.stringify({ placements })));
    await expect(requestLlmChoice({ provider, model: "fixture", apiKey: "secret" }, openingDecision, {
      fetchImpl
    })).resolves.toEqual({
      placements,
      usage: provider === "openai"
        ? { inputTokens: 81, outputTokens: 42 }
        : { inputTokens: 91, outputTokens: 12 }
    });
    const [[, request]] = fetchImpl.mock.calls;
    const payload = JSON.parse(request.body);
    const input = provider === "openai" ? payload.input : payload.messages[0].content;
    const format = provider === "openai" ? payload.text.format : payload.output_config.format;
    expect(JSON.parse(input)).toEqual(openingDecision);
    expect(format.type).toBe("json_schema");
    if (provider === "openai") {
      expect(format).toMatchObject({ name: "settlehex_opening", strict: true });
    }
    expect(format.schema).toMatchObject({
      type: "object",
      required: ["placements"],
      additionalProperties: false,
      properties: {
        placements: {
          type: "array",
          items: {
            type: "object",
            required: ["node", "roadTo"],
            additionalProperties: false,
            properties: { node: { type: "integer" }, roadTo: { type: "integer" } }
          }
        }
      }
    });
    expect(Object.keys(format.schema.properties)).toEqual(["placements"]);
  });

  it.each([1, 2])("accepts one opening pair when the pair limit is %s", async (maxPairs) => {
    const placements = [openingPair];
    const fetchImpl = mockResponse(structuredResponse("anthropic", JSON.stringify({ placements })));
    await expect(requestLlmChoice(
      { provider: "anthropic", model: "fixture", apiKey: "secret" },
      { ...openingDecision, opening: { ...openingDecision.opening, maxPairs } },
      { fetchImpl }
    )).resolves.toMatchObject({ placements });
  });

  it.each([
    ["a legacy move choice", { choice: "A1" }],
    ["zero pairs", { placements: [] }],
    ["three pairs", { placements: [openingPair, openingPair, openingPair] }],
    ["a negative node", { placements: [{ node: -1, roadTo: 3 }] }],
    ["an unsafe integer", { placements: [{ node: 0, roadTo: Number.MAX_SAFE_INTEGER + 1 }] }],
    ["a fractional node", { placements: [{ node: 0.5, roadTo: 3 }] }],
    ["a string node", { placements: [{ node: 0, roadTo: "3" }] }],
    ["a missing field", { placements: [{ node: 0 }] }],
    ["an extra pair field", { placements: [{ ...openingPair, note: "private output" }] }],
    ["an extra top-level field", { placements: [openingPair], note: "private output" }]
  ])("rejects %s in opening output", async (_label, result) => {
    const fetchImpl = mockResponse(structuredResponse("openai", JSON.stringify(result)));
    await expect(requestLlmChoice(
      { provider: "openai", model: "fixture", apiKey: "secret" },
      openingDecision,
      { fetchImpl }
    )).rejects.toMatchObject({
      code: "invalid-response",
      usage: { inputTokens: 81, outputTokens: 42 }
    });
  });

  it("rejects two opening pairs when only one can be played before the opponent", async () => {
    const timings = { ...openingDecision.opening, maxPairs: 1 };
    const placements = [openingPair, { node: 5, roadTo: 8 }];
    const fetchImpl = mockResponse(structuredResponse("anthropic", JSON.stringify({ placements })));
    await expect(requestLlmChoice(
      { provider: "anthropic", model: "fixture", apiKey: "secret" },
      { ...openingDecision, opening: timings },
      { fetchImpl }
    )).rejects.toMatchObject({ code: "invalid-response" });
  });

  it("rejects opening output above its text size limit", async () => {
    const text = " ".repeat(257) + JSON.stringify({ placements: [openingPair] });
    const fetchImpl = mockResponse(structuredResponse("anthropic", text));
    await expect(requestLlmChoice(
      { provider: "anthropic", model: "fixture", apiKey: "secret" },
      openingDecision,
      { fetchImpl }
    )).rejects.toMatchObject({ code: "invalid-response" });
  });
});

const postRollDecision = {
  board: { edgeIds: ["3,5"] },
  position: { stage: "postRoll" },
  choices: [
    { id: "trade:Wood:Ore", label: "Trade 4 Wood for 1 Ore" },
    { id: "end", label: "End turn" }
  ],
  turnPlan: {
    maxSteps: 6,
    targetsBeforePayment: { road: ["3,5"], settlement: [7], city: [12] },
    maritimeRates: { Wood: 4, Brick: 3, Sheep: 2, Wheat: 3, Ore: 3 },
  }
};

describe("requestLlmChoice post-roll plans", () => {
  it.each(["openai", "anthropic"])("uses the structured action list and compact choices with %s", async (provider) => {
    const actions = ["trade:Wood:Ore", "city:12", "end"];
    const fetchImpl = mockResponse(structuredResponse(provider, JSON.stringify({ actions })));
    await expect(requestLlmChoice(
      { provider, model: "fixture", apiKey: "secret" },
      postRollDecision,
      { fetchImpl }
    )).resolves.toEqual({
      actions,
      usage: provider === "openai"
        ? { inputTokens: 81, outputTokens: 42 }
        : { inputTokens: 91, outputTokens: 12 }
    });
    const [[, request]] = fetchImpl.mock.calls;
    const payload = JSON.parse(request.body);
    const input = provider === "openai" ? payload.input : payload.messages[0].content;
    const format = provider === "openai" ? payload.text.format : payload.output_config.format;
    const instructions = provider === "openai" ? payload.instructions : payload.system;
    expect(instructions).toContain("trade:Wood:Ore");
    expect(instructions).toContain("Sheep");
    expect(instructions).toContain("Wheat");
    expect(JSON.parse(input)).toEqual({
      board: postRollDecision.board,
      position: postRollDecision.position,
      choices: [["trade:Wood:Ore", "Trade 4 Wood for 1 Ore"], ["end", "End turn"]],
      turnPlan: postRollDecision.turnPlan,
    });
    if (provider === "openai") {
      expect(format).toMatchObject({ name: "settlehex_turn_plan", strict: true });
    }
    expect(format.type).toBe("json_schema");
    expect(format.schema).toEqual({
      type: "object",
      required: ["actions"],
      additionalProperties: false,
      properties: { actions: { type: "array", items: { type: "string" } } }
    });
  });

  it("accepts a one-step plan without a terminal action", async () => {
    const actions = ["trade:Wood:Ore"];
    const fetchImpl = mockResponse(structuredResponse("anthropic", JSON.stringify({ actions })));
    await expect(requestLlmChoice(
      { provider: "anthropic", model: "fixture", apiKey: "secret" },
      postRollDecision,
      { fetchImpl }
    )).resolves.toMatchObject({ actions });
  });

  it.each([
    ["the ordinary choice shape", { choice: "end" }],
    ["an empty list", { actions: [] }],
    ["more than six actions", { actions: Array(7).fill("trade:Wood:Ore") }],
    ["a non-string action", { actions: [4] }],
    ["an empty action ID", { actions: [""] }],
    ["a whitespace-only action ID", { actions: ["   "] }],
    ["an overlong action ID", { actions: ["a".repeat(65)] }],
    ["an extra field", { actions: ["end"], note: "private output" }]
  ])("rejects %s in post-roll output", async (_label, result) => {
    const fetchImpl = mockResponse(structuredResponse("openai", JSON.stringify(result)));
    await expect(requestLlmChoice(
      { provider: "openai", model: "fixture", apiKey: "secret" },
      postRollDecision,
      { fetchImpl }
    )).rejects.toMatchObject({
      code: "invalid-response",
      usage: { inputTokens: 81, outputTokens: 42 }
    });
  });

  it("enforces the requested limit when it is below six", async () => {
    const fetchImpl = mockResponse(structuredResponse("anthropic", JSON.stringify({
      actions: ["trade:Wood:Ore", "end"]
    })));
    await expect(requestLlmChoice(
      { provider: "anthropic", model: "fixture", apiKey: "secret" },
      { ...postRollDecision, turnPlan: { maxSteps: 1 } },
      { fetchImpl }
    )).rejects.toMatchObject({ code: "invalid-response" });
  });

  it("rejects an unsupported step limit before requesting inference", async () => {
    const fetchImpl = vi.fn();
    await expect(requestLlmChoice(
      { provider: "anthropic", model: "fixture", apiKey: "secret" },
      { ...postRollDecision, turnPlan: { maxSteps: 7 } },
      { fetchImpl }
    )).rejects.toMatchObject({ code: "invalid-turn-plan" });
    expect(fetchImpl).not.toHaveBeenCalled();
  });
});

const discardDecision = {
  board: { tiles: [{ id: "0", number: 6 }] },
  position: { stage: "robberDiscard" },
  discard: { requiredCount: 5, availableCounts: [1, 1, 2, 2, 4] }
};

describe("requestLlmChoice discards", () => {
  it.each(["openai", "anthropic"])("sends compact discard constraints and parses the count vector with %s", async (provider) => {
    const discardCounts = [1, 1, 2, 0, 1];
    const fetchImpl = mockResponse(structuredResponse(provider, JSON.stringify({ discardCounts })));
    await expect(requestLlmChoice({ provider, model: "fixture", apiKey: "secret" }, discardDecision, {
      fetchImpl
    })).resolves.toMatchObject({ discardCounts });
    const [[, request]] = fetchImpl.mock.calls;
    const payload = JSON.parse(request.body);
    const input = provider === "openai" ? payload.input : payload.messages[0].content;
    const format = provider === "openai" ? payload.text.format : payload.output_config.format;
    expect(JSON.parse(input)).toEqual(discardDecision);
    expect(format.schema).toEqual({
      type: "object",
      properties: { discardCounts: { type: "array", items: { type: "integer" } } },
      required: ["discardCounts"],
      additionalProperties: false
    });
  });

  it.each([
    ["openai", { discardCounts: [1, 1, -2, 0, 1] }],
    ["anthropic", { discardCounts: [1, 1, 2.5, 0, 1] }],
    ["openai", { discardCounts: [1, 1, "2", 0, 1] }],
    ["anthropic", { discardCounts: [1, 1, 2, 0] }],
    ["openai", { discardCounts: [1, 1, 2, 0, 1, 0] }],
    ["anthropic", { discardCounts: [1, 1, 2, 0, Number.MAX_SAFE_INTEGER + 1] }],
    ["openai", { discardCounts: [1, 1, 2, 0, 1], move: "invalid" }],
    ["anthropic", { choice: "A1" }]
  ])("rejects a malformed discard vector from %s", async (provider, result) => {
    const fetchImpl = mockResponse(structuredResponse(provider, JSON.stringify(result)));
    await expect(requestLlmChoice({ provider, model: "fixture", apiKey: "secret" }, discardDecision, {
      fetchImpl
    })).rejects.toMatchObject({ code: "invalid-response" });
  });
});

describe("OpenAI public-board prompt caching", () => {
  it.each([
    ["choice", "gpt-6-luna", decision, { choice: "A2" }],
    ["opening", "gpt-6.1-terra", openingDecision, { placements: [openingPair] }],
    ["turn plan", "gpt-6.2-astra", postRollDecision, { actions: ["end"] }],
    ["discard", "gpt-6-luna", discardDecision, { discardCounts: [1, 1, 2, 0, 1] }],
    ["v7 choice", "gpt-6-luna", {
      ...decision,
      protocol: "settlehex-duel/7",
      position: { ...decision.position, events: [], newEventsStart: 0, privateNote: "Target the ore port" }
    }, { choice: "A2", privateNote: null, tableTalk: null }],
  ])("keeps the canonical %s semantics and caches only the public board for %s", async (_mode, model, data, result) => {
    const fetchImpl = mockResponse(structuredResponse("openai", JSON.stringify(result)));
    const privateData = {
      ...data,
      position: { ...data.position, self: { resources: { Ore: 15 }, devCards: { knight: 3 } } },
    };
    for (const requestedModel of ["fixture", model]) {
      await requestLlmChoice(
        { provider: "openai", model: requestedModel, apiKey: "secret", reasoningEffort: "low" },
        privateData,
        { fetchImpl }
      );
    }

    const [legacy, cached] = fetchImpl.mock.calls.map(([, init]) => JSON.parse(init.body));
    expect(legacy.input).toEqual(expect.any(String));
    expect(legacy).not.toHaveProperty("prompt_cache_options");
    expect(cached.prompt_cache_options).toEqual({ mode: "explicit" });
    const { input, prompt_cache_options, ...cachedSettings } = cached;
    const { input: legacyInput, ...legacySettings } = legacy;
    expect(cachedSettings).toEqual({ ...legacySettings, model });
    const { board, ...seatView } = JSON.parse(legacyInput);
    expect(input).toEqual([{
      role: "user",
      content: [
        { type: "input_text", text: JSON.stringify({ board }), prompt_cache_breakpoint: { mode: "explicit" } },
        { type: "input_text", text: JSON.stringify(seatView) },
      ],
    }]);
    expect(seatView.position.self).toEqual(privateData.position.self);
    if (data.protocol) {
      expect(seatView.position.privateNote).toBe("Target the ore port");
      expect(input[0].content[0].text).not.toContain("Target the ore port");
    }
  });

  it("keeps a rejected explicit request to one attempt and reports a sanitized error", async () => {
    const responseText = "private provider body";
    const fetchImpl = vi.fn(async () => new Response(responseText, { status: 400 }));
    const onResponseMetadata = vi.fn();
    const attempted = requestLlmChoice(
      { provider: "openai", model: "gpt-6.2-astra", apiKey: "secret" },
      discardDecision,
      { fetchImpl, onResponseMetadata }
    );
    await expect(attempted).rejects.toMatchObject({ code: "http-error", status: 400 });
    await expect(attempted).rejects.not.toHaveProperty("message", responseText);
    expect(fetchImpl).toHaveBeenCalledTimes(1);
    expect(onResponseMetadata).not.toHaveBeenCalled();
    const [[, init]] = fetchImpl.mock.calls;
    const payload = JSON.parse(init.body);
    expect(payload.prompt_cache_options).toEqual({ mode: "explicit" });
    expect(payload.input).toEqual([{
      role: "user",
      content: [
        { type: "input_text", text: JSON.stringify({ board: discardDecision.board }), prompt_cache_breakpoint: { mode: "explicit" } },
        { type: "input_text", text: JSON.stringify({ position: discardDecision.position, discard: discardDecision.discard }) },
      ],
    }]);
  });
});

describe("v7 decision extras", () => {
  const cases = [
    [decision, { choice: "A2" }, { choiceID: "A2" }],
    [openingDecision, { placements: [openingPair] }, { placements: [openingPair] }],
    [postRollDecision, { actions: ["end"] }, { actions: ["end"] }],
    [discardDecision, { discardCounts: [1, 1, 2, 0, 1] }, { discardCounts: [1, 1, 2, 0, 1] }]
  ];
  const protocol = "settlehex-duel/7";

  it.each([
    ["openai", "gpt-6-luna", 10],
    ["openai", "fixture", 650],
    ["anthropic", "fixture", 10]
  ])("keeps newer entries and the current position within the %s %s request limit", async (provider, model, newEventsStart) => {
    const events = Array.from({ length: 700 }, (_, turn) => ({
      type: "table:talk", actorId: "1", turn, data: { text: '🧱"'.repeat(48) }
    }));
    const position = {
      ...decision.position, events, newEventsStart, privateNote: "Remember the ore port.", self: { resources: { Ore: 2 } }
    };
    const result = { choice: "A2", privateNote: null, tableTalk: null };
    const fetchImpl = mockResponse(structuredResponse(provider, JSON.stringify(result)));
    await expect(requestLlmChoice({ provider, model }, { ...decision, position, protocol }, { fetchImpl }))
      .resolves.toMatchObject({ choiceID: "A2" });

    expect(fetchImpl).toHaveBeenCalledTimes(1);
    const body = fetchImpl.mock.calls[0][1].body;
    expect(Buffer.byteLength(body)).toBeLessThanOrEqual(64 * 1024);
    const payload = JSON.parse(body);
    const input = provider === "anthropic" ? JSON.parse(payload.messages[0].content)
      : typeof payload.input === "string" ? JSON.parse(payload.input)
        : Object.assign({}, ...payload.input[0].content.map(({ text }) => JSON.parse(text)));
    const omitted = events.length - input.position.events.length;
    expect(omitted).toBeGreaterThan(0);
    expect(omitted).toBeLessThan(events.length);
    expect(input).toEqual({
      board: decision.board,
      choices: decision.choices.map(({ id, label }) => [id, label]),
      position: {
        ...position, events: events.slice(omitted), newEventsStart: Math.max(0, newEventsStart - omitted),
        omittedEvents: { total: omitted, unread: Math.max(0, omitted - newEventsStart) }
      }
    });
    expect(payload.instructions ?? payload.system).toContain("position.omittedEvents");
  });

  it.each(["openai", "anthropic"])("carries a note edit and optional public talk on each %s response shape", async provider => {
    for (const [input, coreReply, expected] of cases) {
      const result = { ...coreReply, privateNote: "Target the ore port", tableTalk: "  Good luck!  " };
      const fetchImpl = mockResponse(structuredResponse(provider, JSON.stringify(result)));
      await expect(requestLlmChoice(
        { provider, model: "fixture", apiKey: "secret" },
        { ...input, protocol },
        { fetchImpl }
      )).resolves.toMatchObject({ ...expected, privateNote: "Target the ore port", tableTalk: "Good luck!" });

      const [[, request]] = fetchImpl.mock.calls;
      const payload = JSON.parse(request.body);
      const { schema } = provider === "openai" ? payload.text.format : payload.output_config.format;
      expect(schema.required).toEqual([...Object.keys(coreReply), "privateNote", "tableTalk"]);
      expect(schema.properties).toMatchObject({
        privateNote: { type: ["string", "null"] },
        tableTalk: { type: ["string", "null"] }
      });
    }
  });

  it.each([null, ""])("passes the note edit directive %j and returns no empty public message", async privateNote => {
    const fetchImpl = mockResponse(structuredResponse("openai", JSON.stringify({ choice: "A2", privateNote, tableTalk: " " })));
    await expect(requestLlmChoice(
      { provider: "openai", model: "fixture", apiKey: "secret" },
      { ...decision, protocol },
      { fetchImpl }
    )).resolves.toMatchObject({ choiceID: "A2", privateNote, tableTalk: null });
  });

  it.each([
    { choice: "A2" },
    { choice: "A2", privateNote: "long".repeat(101), tableTalk: null },
    { choice: "A2", privateNote: [], tableTalk: null },
    { choice: "A2", privateNote: null, tableTalk: {} },
    { choice: "A2", privateNote: null, tableTalk: "talk".repeat(41) },
    { choice: "A99", privateNote: null, tableTalk: "Good luck!" }
  ])("rejects invalid v7 output from a completed provider response", async result => {
    const fetchImpl = mockResponse(structuredResponse("openai", JSON.stringify(result)));
    await expect(requestLlmChoice(
      { provider: "openai", model: "fixture", apiKey: "secret" },
      { ...decision, protocol },
      { fetchImpl }
    )).rejects.toMatchObject({ code: "invalid-response" });
  });
});
