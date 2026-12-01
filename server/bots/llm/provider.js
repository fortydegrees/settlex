import { LlmDecisionError, MAX_LLM_REQUEST_BYTES, parseModelDecision, prepareModelDecision } from "./protocol.js";

export { LlmDecisionError } from "./protocol.js";

const REQUEST_TIMEOUT_MS = 20_000;
export const MAX_OUTPUT_TOKENS = 1024;
export function getLlmMaxOutputTokens({ provider, reasoningEffort }) {
  return provider === "openai" && ["medium", "high"].includes(reasoningEffort) ? 4096 : MAX_OUTPUT_TOKENS;
}

const MAX_RESPONSE_BYTES = 64 * 1024;
const OPENAI_BOARD_CACHE_MODELS = new Set(["gpt-6-luna", "gpt-6.1-terra", "gpt-6.2-sol", "gpt-6.2-astra"]);
const OPENAI_BOARD_CACHE_PROFILE = "openai-responses-public-board-cache-v1";

export function getLlmTransportProfile({ provider, model }) {
  if (provider === "openai") {
    return OPENAI_BOARD_CACHE_MODELS.has(model) ? OPENAI_BOARD_CACHE_PROFILE : "openai-responses-json-v1";
  }
  if (provider === "anthropic") return "anthropic-messages-json-v1";
  return null;
}

function openAiInput(input, profile) {
  if (profile !== OPENAI_BOARD_CACHE_PROFILE) return { input };

  // The canonical input already contains the seat-safe observation. Keep
  // the explicit breakpoint on the public board, before all seat-specific data.
  const { board, ...seatView } = JSON.parse(input);
  return {
    prompt_cache_options: { mode: "explicit" },
    input: [{
      role: "user",
      content: [
        { type: "input_text", text: JSON.stringify({ board }), prompt_cache_breakpoint: { mode: "explicit" } },
        { type: "input_text", text: JSON.stringify(seatView) }
      ]
    }]
  };
}

function providerRequest(
  { provider, model, apiKey, reasoningEffort },
  input,
  { name, instructions, schema }
) {
  const format = { type: "json_schema", schema };
  if (provider === "openai") {
    return {
      url: "https://api.openai.com/v1/responses",
      auth: { Authorization: `Bearer ${apiKey}` },
      payload: {
        model,
        instructions,
        ...openAiInput(input, getLlmTransportProfile({ provider, model })),
        max_output_tokens: getLlmMaxOutputTokens({ provider, reasoningEffort }),
        ...(reasoningEffort ? { reasoning: { effort: reasoningEffort } } : {}),
        store: false,
        text: { format: { ...format, name, strict: true } }
      }
    };
  }
  if (provider === "anthropic") {
    return {
      url: "https://api.anthropic.com/v1/messages",
      auth: { "x-api-key": apiKey, "anthropic-version": "2026-10-21" },
      payload: {
        model,
        system: instructions,
        messages: [{ role: "user", content: input }],
        max_tokens: MAX_OUTPUT_TOKENS,
        output_config: { format }
      }
    };
  }
  throw new LlmDecisionError("unsupported-provider");
}

async function readResponse(response) {
  if (!response.body) throw new LlmDecisionError("invalid-response");
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let bytes = 0;
  let text = "";
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) return JSON.parse(text + decoder.decode());
      bytes += value.byteLength;
      if (bytes > MAX_RESPONSE_BYTES) {
        void reader.cancel().catch(() => {});
        throw new LlmDecisionError("response-too-large");
      }
      text += decoder.decode(value, { stream: true });
    }
  } finally {
    reader.releaseLock();
  }
}

function readUsage(provider, raw) {
  const isTokenCount = (value) => Number.isSafeInteger(value) && value >= 0;
  if (!raw) return undefined;
  const { input_tokens, output_tokens } = raw;
  if (!isTokenCount(input_tokens) || !isTokenCount(output_tokens)) return undefined;

  let inputTokens = input_tokens;
  if (provider === "anthropic") {
    for (const count of [raw.cache_creation_input_tokens ?? 0, raw.cache_read_input_tokens ?? 0]) {
      if (!isTokenCount(count)) return undefined;
      inputTokens += count;
    }
    if (!isTokenCount(inputTokens)) return undefined;
  }
  return { inputTokens, outputTokens: output_tokens };
}

function readDecisionText(provider, body) {
  if (provider === "openai") {
    if (body?.status !== "completed" || !Array.isArray(body.output)) return undefined;
    const messages = body.output.filter((item) => item?.type !== "reasoning");
    const [message] = messages;
    if (messages.length !== 1 || message?.type !== "message" ||
        message.role !== "assistant" || message.status !== "completed") return undefined;
    if (!Array.isArray(message.content) || message.content.length !== 1) return undefined;
    const [block] = message.content;
    return block?.type === "output_text" ? block.text : undefined;
  }
  if (body?.stop_reason !== "end_turn" || body.role !== "assistant" ||
      !Array.isArray(body.content)) return undefined;
  const blocks = body.content.filter((block) =>
    block?.type !== "thinking" && block?.type !== "redacted_thinking");
  return blocks.length === 1 && blocks[0]?.type === "text" ? blocks[0].text : undefined;
}

export async function requestLlmChoice(
  config,
  decision,
  { signal, fetchImpl = fetch, timeoutMs = REQUEST_TIMEOUT_MS, onResponseMetadata } = {}
) {
  const deadline = AbortSignal.timeout(timeoutMs);
  const requestSignal = signal ? AbortSignal.any([signal, deadline]) : deadline;
  try {
    const request = prepareModelDecision(decision);
    const { url, auth, payload } = providerRequest(config, request.input, request);
    const body = JSON.stringify(payload);
    if (Buffer.byteLength(body) > MAX_LLM_REQUEST_BYTES) throw new LlmDecisionError("request-too-large");

    const response = await fetchImpl(url, {
      method: "POST",
      headers: { "Content-Type": "application/json", ...auth },
      redirect: "error",
      body,
      signal: requestSignal
    });
    if (!response.ok) {
      void response.body?.cancel().catch(() => {});
      throw new LlmDecisionError("http-error", { status: response.status });
    }

    const result = await readResponse(response);
    requestSignal.throwIfAborted();
    const usage = readUsage(config.provider, result?.usage);
    if (onResponseMetadata && config.provider === "openai") {
      const count = value => Number.isSafeInteger(value) && value >= 0 ? value : null;
      onResponseMetadata({
        model: typeof result?.model === "string" && /^[a-zA-Z0-9._-]{1,120}$/.test(result.model) ? result.model : null,
        completed: result?.status === "completed",
        hitOutputLimit: result?.incomplete_details?.reason === "max_output_tokens",
        cachedTokens: count(result?.usage?.input_tokens_details?.cached_tokens),
        cacheWriteTokens: count(result?.usage?.input_tokens_details?.cache_write_tokens),
        reasoningTokens: count(result?.usage?.output_tokens_details?.reasoning_tokens)
      });
    }
    return parseModelDecision(readDecisionText(config.provider, result), request, usage);
  } catch (error) {
    if (signal?.aborted) throw new LlmDecisionError("cancelled");
    if (deadline.aborted) throw new LlmDecisionError("timeout");
    if (error instanceof LlmDecisionError) throw error;
    if (error instanceof SyntaxError) throw new LlmDecisionError("invalid-response");
    throw new LlmDecisionError("network-error");
  }
}
