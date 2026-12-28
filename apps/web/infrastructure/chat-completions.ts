import { z } from "zod";
import type { Generation, GenerationObserver } from "../application/ai/model";

export function chatEndpoint(base: string) {
  const url = URL.parse(base);
  if (
    url?.protocol !== "https:" ||
    url.username ||
    url.password ||
    url.href.includes("?") ||
    url.href.includes("#")
  )
    return;
  url.pathname = `${url.pathname.replace(/\/+$/, "")}/chat/completions`;
  return url.href;
}

export class ChatFailure extends Error {
  constructor(
    readonly kind:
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
    base: string;
    key: string;
    model: string;
    temperature?: number;
    effort?: string;
    limit?: { field: "max_tokens" | "max_completion_tokens"; value: number };
    jsonMode?: boolean;
    timeoutMs?: number;
  },
  { prompt, schema }: Generation,
  signal: AbortSignal,
  observer?: GenerationObserver,
) {
  const endpoint = chatEndpoint(config.base);
  if (!endpoint || !config.model.trim() || !config.key.trim())
    throw new ChatFailure("networkError");
  const timeout =
    config.timeoutMs === undefined
      ? undefined
      : AbortSignal.timeout(config.timeoutMs);
  const combined = timeout ? AbortSignal.any([signal, timeout]) : signal;
  const key = config.key.trim();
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
  let content = wrap
    ? `将所选结果放入顶层对象的 action 字段。\n${prompt}`
    : prompt;
  let responseFormat: object | undefined;
  if (schema) {
    if (config.jsonMode) {
      content = `只返回符合以下 JSON Schema 的 JSON 对象。\n${JSON.stringify(outputSchema)}\n${content}`;
      responseFormat = { type: "json_object" };
    } else
      responseFormat = {
        type: "json_schema",
        json_schema: { name: "decision", schema: outputSchema, strict: false },
      };
  }
  try {
    combined.throwIfAborted();
    if (import.meta.env.DEV)
      observer?.request?.({ prompt: content, schema: outputSchema });
    const response = await fetch(endpoint, {
      method: "POST",
      redirect: "error",
      credentials: "omit",
      cache: "no-store",
      referrerPolicy: "no-referrer",
      signal: combined,
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${key}`,
      },
      body: JSON.stringify({
        model: config.model.trim(),
        messages: [{ role: "user", content }],
        temperature: config.temperature,
        reasoning_effort: config.effort,
        ...(config.limit && { [config.limit.field]: config.limit.value }),
        response_format: responseFormat,
      }),
    });
    if (response.status === 401 || response.status === 403)
      throw new ChatFailure("authError");
    if (response.status === 429) throw new ChatFailure("rateLimit");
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
      output: result.data?.usage?.completion_tokens,
      total: usage.tokens,
      thinking: usage.reasoningTokens,
    });
    if (text === undefined || (key.length >= 8 && text.includes(key)))
      throw new ChatFailure("badReply");
    if (import.meta.env.DEV)
      observer?.response?.(text.replaceAll(key, "[redacted]"));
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
    throw new ChatFailure(
      error instanceof SyntaxError ? "badReply" : "networkError",
    );
  }
}
