import {
  type ModelProvider,
  type Sampling,
  type SamplingLimits,
  samplingModes,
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
  prompt(
    text: string,
    options: { signal: AbortSignal; responseConstraint?: object },
  ): Promise<string>;
  destroy(): void;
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
        sampling: {
          modes:
            typeof base.samplingMode === "string" ? samplingModes : undefined,
          limits: limits ?? undefined,
        },
        close: () => base.destroy(),
        async fits({ prompt, schema }, signal) {
          const measure = base.measureContextUsage ?? base.measureInputUsage;
          const limit = base.contextWindow ?? base.inputQuota;
          if (!measure || !limit) return undefined;
          try {
            const used = base.contextUsage ?? base.inputUsage ?? 0;
            const size = await measure.call(base, prompt, {
              signal,
              responseConstraint: schema,
            });
            // 给操作 JSON 留出输出空间；实测仍可能超限。
            return used + size + 128 <= limit;
          } catch (error) {
            signal.throwIfAborted();
            if (error instanceof Error && error.name === "QuotaExceededError")
              return false;
            return undefined;
          }
        },
        async generate({ prompt, schema }, signal) {
          signal.throwIfAborted();
          const copy = await base.clone({ signal });
          try {
            signal.throwIfAborted();
            return await copy.prompt(prompt, {
              signal,
              ...(schema && { responseConstraint: schema }),
            });
          } finally {
            copy.destroy();
          }
        },
      };
    },
  };
}
const host: typeof globalThis & { LanguageModel?: PromptApi } = globalThis;
export const promptApi = browserModel(host);
