import { z } from "zod";
import type { Generation, GenerationObserver } from "../application/ai/model";

function serviceEndpoint(
  base: string,
  local: boolean,
  path: "models" | "chat/completions",
) {
  const url = URL.parse(base);
  if (!url) return;
  const loopback =
    ["localhost", "[::1]"].includes(url.hostname) ||
    /^127(?:\.\d+){3}$/.test(url.hostname);
  if (
    local !== loopback ||
    (url.protocol !== "https:" && !(local && url.protocol === "http:")) ||
    url.username ||
    url.password ||
    url.href.includes("?") ||
    url.href.includes("#")
  )
    return;
  url.pathname = `${url.pathname.replace(/\/+$/, "")}/${path}`;
  return url.href;
}

export function chatEndpoint(base: string, local = false) {
  return serviceEndpoint(base, local, "chat/completions");
}

const modelList = z.object({
  data: z.array(z.object({ id: z.string().trim().min(1) })),
});
function serviceOptions(local: boolean, key: string) {
  const headers: Record<string, string> = {};
  if (!local) headers.Authorization = `Bearer ${key.trim()}`;
  return {
    redirect: "error",
    credentials: "omit",
    cache: "no-store",
    referrerPolicy: "no-referrer",
    headers,
  } satisfies RequestInit;
}

export async function listModels(
  config: { base: string; local: boolean; key: string },
  signal: AbortSignal,
) {
  const endpoint = serviceEndpoint(config.base, config.local, "models");
  if (!endpoint || (!config.local && !config.key.trim()))
    throw new ChatFailure("networkError");
  const response = await fetch(endpoint, {
    ...serviceOptions(config.local, config.key),
    signal: AbortSignal.any([signal, AbortSignal.timeout(5000)]),
  });
  if (!config.local && (response.status === 401 || response.status === 403))
    throw new ChatFailure("authError");
  if (!response.ok) throw new ChatFailure("httpError", response.status);
  const { data } = modelList.parse(await response.json());
  const key = config.key.trim();
  if (
    !config.local &&
    key.length >= 8 &&
    data.some(({ id }) => id.includes(key))
  )
    throw new ChatFailure("badReply");
  return [...new Set(data.map(({ id }) => id))];
}

export class ChatFailure extends Error {
  constructor(
    readonly kind:
      | "localMissing"
      | "localDenied"
      | "authError"
      | "rateLimit"
      | "networkError"
      | "badReply"
      | "httpError"
      | "testTimeout",
    readonly status?: number,
  ) {
    super(kind);
  }
}

const reply = z.object({
  choices: z.array(z.object({ message: z.object({ content: z.string() }) })),
  usage: z
    .object({
      total_tokens: z.number().int().nonnegative().optional(),
      prompt_tokens: z.number().int().nonnegative().optional(),
      prompt_tokens_details: z
        .object({ cached_tokens: z.int().nonnegative() })
        .nullish()
        .catch(undefined),
      prompt_cache_hit_tokens: z
        .int()
        .nonnegative()
        .optional()
        .catch(undefined),
      completion_tokens: z.number().int().nonnegative().optional(),
      completion_tokens_details: z
        .object({ reasoning_tokens: z.number().int().nonnegative() })
        .nullish()
        .catch(undefined),
    })
    .nullish()
    .catch(undefined),
});

export async function chatCompletion(
  config: {
    local?: boolean;
    base: string;
    key: string;
    model: string;
    temperature?: number;
    effort?: string;
    limit?: { field: "max_tokens" | "max_completion_tokens"; value: number };
    onReply?: () => void;
    jsonMode?: boolean;
    timeoutMs?: number;
  },
  { prompt, schema, context }: Generation,
  signal: AbortSignal,
  observer?: GenerationObserver,
) {
  const endpoint = chatEndpoint(config.base, config.local);
  if (
    !endpoint ||
    !config.model.trim() ||
    (!config.local && !config.key.trim())
  )
    throw new ChatFailure("networkError");
  const timeout =
    config.timeoutMs === undefined
      ? undefined
      : AbortSignal.timeout(config.timeoutMs);
  const combined = timeout ? AbortSignal.any([signal, timeout]) : signal;
  const key = config.local ? "" : config.key.trim();
  const options = serviceOptions(config.local ?? false, key);
  // 出牌和响应可能包含多种操作。服务要求根节点为对象，控制器仍接收原始操作。
  const wrap = schema && "anyOf" in schema;
  const outputSchema = wrap
    ? {
        type: "object",
        properties: { action: schema },
        required: ["action"],
        additionalProperties: false,
      }
    : schema;
  let instructions = wrap ? "将所选结果放入顶层对象的 action 字段。\n" : "";
  let responseFormat: object | undefined;
  if (schema) {
    if (config.jsonMode) {
      instructions = `只返回符合以下 JSON Schema 的 JSON 对象。\n${JSON.stringify(outputSchema)}\n${instructions}`;
      responseFormat = { type: "json_object" };
    } else
      responseFormat = {
        type: "json_schema",
        json_schema: { name: "decision", schema: outputSchema, strict: false },
      };
  }
  // Chat Completions 每次都需要完整上下文。把可变的输出约束放在稳定前缀之后。
  const prefix = context
    ? context.knowledge + context.history + context.historyEnd
    : "";
  const content = prefix + instructions + prompt.slice(prefix.length);
  try {
    combined.throwIfAborted();
    if (import.meta.env.DEV)
      observer?.request?.({ prompt: content, schema: outputSchema });
    const response = await fetch(endpoint, {
      method: "POST",
      ...options,
      signal: combined,
      headers: { "Content-Type": "application/json", ...options.headers },
      body: JSON.stringify({
        model: config.model.trim(),
        messages: [{ role: "user", content }],
        temperature: config.temperature,
        reasoning_effort: config.effort,
        ...(config.limit && { [config.limit.field]: config.limit.value }),
        response_format: responseFormat,
      }),
    });
    if (config.local && response.status === 404)
      throw new ChatFailure("localMissing");
    if (config.local && response.status === 403)
      throw new ChatFailure("localDenied");
    if (response.status === 401 || response.status === 403)
      throw new ChatFailure("authError");
    if (response.status === 429) throw new ChatFailure("rateLimit");
    if (response.status === 400 && context) {
      const failure = z.object({
        error: z.object({ code: z.literal("context_length_exceeded") }),
      });
      if (
        failure.safeParse(await response.json().catch(() => undefined)).success
      )
        throw new DOMException("输入超过上下文容量", "QuotaExceededError");
    }
    if (!response.ok) throw new ChatFailure("httpError", response.status);
    const result = reply.safeParse(await response.json());
    combined.throwIfAborted();
    const text = result.data?.choices[0]?.message.content;
    const usage = {
      tokens: result.data?.usage?.total_tokens,
      reasoningTokens:
        result.data?.usage?.completion_tokens_details?.reasoning_tokens,
    };
    observer?.usage({
      input: result.data?.usage?.prompt_tokens,
      cachedInput:
        result.data?.usage?.prompt_tokens_details?.cached_tokens ??
        result.data?.usage?.prompt_cache_hit_tokens,
      output: result.data?.usage?.completion_tokens,
      total: usage.tokens,
      thinking: usage.reasoningTokens,
    });
    if (text === undefined || (key.length >= 8 && text.includes(key)))
      throw new ChatFailure("badReply");
    config.onReply?.();
    if (import.meta.env.DEV)
      observer?.response?.(key ? text.replaceAll(key, "[redacted]") : text);
    if (wrap) {
      const value: unknown = JSON.parse(text);
      if (
        !value ||
        typeof value !== "object" ||
        !("action" in value) ||
        Object.keys(value).length !== 1
      )
        throw new ChatFailure("badReply");
      return {
        text: JSON.stringify(value.action),
        ...usage,
      };
    }
    return { text, ...usage };
  } catch (error) {
    signal.throwIfAborted();
    if (timeout?.aborted) throw new ChatFailure("testTimeout");
    if (error instanceof ChatFailure) throw error;
    if (error instanceof DOMException && error.name === "QuotaExceededError")
      throw error;
    throw new ChatFailure(
      error instanceof SyntaxError ? "badReply" : "networkError",
    );
  }
}
