import {
  type ModelProvider,
  type Sampling,
  type SamplingLimits,
  samplingModes,
  type TextModel,
} from "../application/ai/model";

interface Session {
  samplingMode?: string;
  contextWindow?: number;
  contextUsage?: number;
  inputQuota?: number;
  inputUsage?: number;
  measureContextUsage?: (
    text: string,
    options: { signal: AbortSignal; responseConstraint?: object },
  ) => Promise<number>;
  measureInputUsage?: Session["measureContextUsage"];
  clone(options: { signal: AbortSignal }): Promise<Session>;
  append?(
    messages: { role: "user"; content: string }[],
    options: { signal: AbortSignal },
  ): Promise<void>;
  prompt(
    text: string,
    options: { signal: AbortSignal; responseConstraint?: object },
  ): Promise<string>;
  destroy(): void;
}

async function ask(
  session: Session,
  prompt: string,
  schema: object | undefined,
  signal: AbortSignal,
) {
  signal.throwIfAborted();
  const copy = await session.clone({ signal });
  try {
    signal.throwIfAborted();
    return await copy.prompt(prompt, {
      signal,
      ...(schema && { responseConstraint: schema }),
    });
  } finally {
    copy.destroy();
  }
}

async function fits(
  session: Session,
  prompt: string,
  schema: object | undefined,
  signal: AbortSignal,
) {
  const measure = session.measureContextUsage ?? session.measureInputUsage;
  const limit = session.contextWindow ?? session.inputQuota;
  if (!measure || !limit) return undefined;
  try {
    const used = session.contextUsage ?? session.inputUsage ?? 0;
    const size = await measure.call(session, prompt, {
      signal,
      responseConstraint: schema,
    });
    // 给操作 JSON 留出输出空间，实测仍可能超限。
    return used + size + 128 <= limit;
  } catch (error) {
    signal.throwIfAborted();
    if (error instanceof Error && error.name === "QuotaExceededError")
      return false;
    return undefined;
  }
}

// 持久副本只接收规则和引擎确认的摘要。每次推理使用临时副本，旧局面、无效回复和取消的操作不会进入下次请求。
function seatSession(base: Session): TextModel {
  const lifetime = new AbortController();
  type Cached = { session: Session; text: string };
  let knowledge: Cached | undefined;
  let history: Cached | undefined;
  function clear() {
    history?.session.destroy();
    history = undefined;
    knowledge?.session.destroy();
    knowledge = undefined;
  }
  async function extend(parent: Session, text: string, signal: AbortSignal) {
    const session = await parent.clone({ signal: lifetime.signal });
    try {
      signal.throwIfAborted();
      if (!session.append)
        throw new DOMException("无法预加载", "NotSupportedError");
      await session.append([{ role: "user", content: text }], { signal });
      signal.throwIfAborted();
      return { session, text };
    } catch (error) {
      session.destroy();
      throw error;
    }
  }
  return {
    fits({ prompt, schema, context }, signal) {
      if (!context || knowledge?.text !== context.knowledge)
        return fits(base, prompt, schema, signal);
      const saved =
        history && context.history.startsWith(history.text)
          ? history
          : undefined;
      const suffix = prompt.slice(
        knowledge.text.length + (saved?.text.length ?? 0),
      );
      return fits(saved?.session ?? knowledge.session, suffix, schema, signal);
    },
    close() {
      lifetime.abort();
      clear();
    },
    async generate({ prompt, schema, context }, signal) {
      const abort = AbortSignal.any([signal, lifetime.signal]);
      abort.throwIfAborted();
      if (!context) return ask(base, prompt, schema, abort);
      try {
        if (knowledge?.text !== context.knowledge) {
          clear();
          knowledge = await extend(base, context.knowledge, abort);
        }
        const previous =
          history && context.history.startsWith(history.text)
            ? history
            : undefined;
        if (history?.text !== context.history) {
          const extra = context.history.slice(previous?.text.length ?? 0);
          const next = extra
            ? await extend(previous?.session ?? knowledge.session, extra, abort)
            : undefined;
          history?.session.destroy();
          history = next && { session: next.session, text: context.history };
        }
      } catch (error) {
        abort.throwIfAborted();
        clear();
        if (error instanceof Error && error.name === "NotSupportedError")
          return ask(base, prompt, schema, abort);
        throw error;
      }
      const body = prompt.slice(
        context.knowledge.length + context.history.length,
      );
      return ask(history?.session ?? knowledge.session, body, schema, abort);
    },
  };
}

// 游戏只输出英文键名和数字。中文提示词沿用浏览器默认输入配置。
const jsonOutput = {
  expectedOutputs: [{ type: "text", languages: ["en"] }],
} as const;

interface PromptApi {
  params?: () => Promise<SamplingLimits | null>;
  availability(
    options?: Partial<typeof jsonOutput> & Partial<Sampling>,
  ): Promise<"available" | "downloadable" | "downloading" | "unavailable">;
  create(
    options: Partial<typeof jsonOutput> &
      Partial<Sampling> & {
        signal: AbortSignal;
        monitor: (monitor: {
          addEventListener: (
            type: "downloadprogress",
            listener: (event: ProgressEvent) => void,
          ) => void;
        }) => void;
      },
  ): Promise<Session>;
}

export function browserModel(host: {
  isSecureContext?: boolean;
  LanguageModel?: PromptApi;
}): ModelProvider {
  let output: typeof jsonOutput | undefined = jsonOutput;
  return {
    async availability(sampling) {
      const api = host.LanguageModel;
      if (host.isSecureContext === false) return "insecure";
      if (!api?.availability || !api.create) return "missingApi";
      const status = await api.availability({ ...jsonOutput, ...sampling });
      // 某些实现只接受默认配置。创建会话时沿用检测通过的配置。
      output = status === "unavailable" ? undefined : jsonOutput;
      if (output) return status;
      return sampling ? api.availability(sampling) : api.availability();
    },
    async open(signal, progress, sampling) {
      const api = host.LanguageModel;
      if (!api) throw new Error("浏览器未提供 Prompt API");
      const base = await api.create({
        ...output,
        ...sampling,
        signal,
        monitor: (monitor) =>
          monitor.addEventListener("downloadprogress", (event) =>
            progress(event.loaded),
          ),
      });
      // 数值采样属于可选能力。查询失败时仍可使用浏览器默认值。
      let limits: SamplingLimits | null | undefined;
      try {
        limits = await api.params?.();
      } catch {
        limits = undefined;
      }
      if (signal.aborted) {
        base.destroy();
        signal.throwIfAborted();
      }
      return {
        forSeat: base.append ? () => seatSession(base) : undefined,
        sampling: {
          modes:
            typeof base.samplingMode === "string" ? samplingModes : undefined,
          limits: limits ?? undefined,
        },
        close: () => base.destroy(),
        fits({ prompt, schema }, signal) {
          return fits(base, prompt, schema, signal);
        },
        async generate({ prompt, schema }, signal) {
          return ask(base, prompt, schema, signal);
        },
      };
    },
  };
}
const host: typeof globalThis & { LanguageModel?: PromptApi } = globalThis;
export const promptApi = browserModel(host);
