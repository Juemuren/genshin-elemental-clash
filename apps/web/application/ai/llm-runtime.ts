import { type BotController, decideBasic } from "@gec/controllers";
import { createStore } from "zustand/vanilla";
import {
  chatCompletion,
  chatEndpoint,
} from "../../infrastructure/chat-completions";
import { promptApi } from "../../infrastructure/prompt-api";
import type { Settings, workbenchChoices } from "../settings";
import { type FallbackReason, languageBot } from "./language";
import type { DecisionStat, Outcome } from "./llm-statistics";
import type {
  Availability,
  Generation,
  ModelProvider,
  Sampling,
  SamplingCapabilities,
  TextModel,
} from "./model";
import { styles } from "./presets";

type Status =
  | {
      kind:
        | "off"
        | "checking"
        | Exclude<Availability, "available">
        | "failed"
        | "cancelled";
    }
  | { kind: "loading"; progress?: number }
  | {
      kind: "ready";
      sampling?: SamplingCapabilities;
      fallback?: FallbackReason;
    };

type Effort = (typeof workbenchChoices.effort.values)[number];
type ServicePreset = {
  base: string;
  model: string;
  jsonMode: boolean;
  efforts: readonly Effort[];
  limitField: "max_tokens" | "max_completion_tokens";
};
type PresetId = (typeof workbenchChoices.servicePreset.values)[number];
const servicePresets = {
  deepseek: {
    base: "https://api.deepseek.com",
    model: "deepseek-flash",
    jsonMode: true,
    efforts: ["default", "disabled", "low", "high", "max"],
    limitField: "max_tokens",
  },
  openai: {
    base: "https://api.openai.com/v1",
    model: "gpt-5.4-mini",
    jsonMode: false,
    efforts: ["default", "disabled", "low", "medium", "high", "xhigh"],
    limitField: "max_completion_tokens",
  },
  ollama: {
    base: "http://127.0.0.1:11434/v1",
    model: "",
    jsonMode: false,
    efforts: ["default"],
    limitField: "max_tokens",
  },
  customApi: {
    base: "",
    model: "",
    jsonMode: false,
    efforts: ["default", "disabled", "low", "medium", "high"],
    limitField: "max_tokens",
  },
} satisfies Record<PresetId, ServicePreset>;
const initialService: ServicePreset & {
  local: boolean;
  preset: PresetId;
  key: string;
  temperature: string;
  effort: Effort;
  tokenLimit: string;
} = {
  local: false,
  preset: "customApi",
  ...servicePresets.customApi,
  key: "",
  temperature: "",
  effort: "default",
  tokenLimit: "",
};
export const serviceSettings = createStore(() => initialService);
export function selectServicePreset(preset: PresetId) {
  const { local, preset: current } = serviceSettings.getState();
  if (
    preset === current ||
    (preset !== "customApi" && (preset === "ollama") !== local)
  )
    return;
  llmRuntime.stop();
  serviceSettings.setState(
    { ...initialService, ...servicePresets[preset], local, preset },
    true,
  );
}
export function serviceConfig(draft: typeof initialService) {
  const { base, key, model, temperature, effort, tokenLimit } = draft;
  if (
    !chatEndpoint(base, draft.local) ||
    !model.trim() ||
    (!draft.local && !key.trim()) ||
    !draft.efforts.includes(effort) ||
    (tokenLimit !== "" &&
      (!Number.isSafeInteger(Number(tokenLimit)) || Number(tokenLimit) < 1)) ||
    !(Number(temperature) >= 0 && Number(temperature) <= 2)
  )
    return;
  const reasoning = effort === "disabled" ? "none" : effort;
  return {
    local: draft.local,
    base,
    effort: reasoning === "default" ? undefined : reasoning,
    limit: tokenLimit
      ? { field: draft.limitField, value: Number(tokenLimit) }
      : undefined,
    jsonMode: draft.jsonMode,
    key,
    model,
    temperature: temperature ? Number(temperature) : undefined,
  };
}
export function updateService(change: Partial<typeof initialService>) {
  llmRuntime.stop();
  serviceSettings.setState(
    change.base === undefined ? change : { ...change, key: "" },
  );
}
export function applyServiceConfig() {
  const config = serviceConfig(serviceSettings.getState());
  if (!config) return;
  return llmRuntime.prepare({
    availability: async () => "available",
    open: async () => ({
      name: config.model.trim(),
      generate: async (request, signal, observer) =>
        (await chatCompletion(config, request, signal, observer)).text,
      close: () => {},
    }),
  });
}

export function createLlmRuntime() {
  const state = createStore<Status>(() => ({ kind: "off" }));
  let timeoutMs = 30000;
  function setTimeoutSeconds(seconds: Settings["llmTimeout"]) {
    timeoutMs = Number(seconds) * 1000;
  }
  let style: string = styles.sport;
  let context: Settings["llmProfile"]["context"] = "auto";
  function setProfile(profile: Settings["llmProfile"]) {
    context = profile.context;
    style =
      profile.style === "custom"
        ? profile.custom.trim()
        : styles[profile.style];
  }
  async function test(request: Generation, signal: AbortSignal) {
    const current = active;
    if (!current) throw new Error("模型未就绪");
    const combined = AbortSignal.any([
      signal,
      current.signal,
      AbortSignal.timeout(timeoutMs),
    ]);
    const text = await current.model.generate(request, combined);
    combined.throwIfAborted();
    return text;
  }
  let lifetime: AbortController | undefined;
  let active: { model: TextModel; signal: AbortSignal } | undefined;
  function stop() {
    lifetime?.abort();
    lifetime = undefined;
    active?.model.close();
    active = undefined;
    state.setState({ kind: "off" }, true);
  }

  async function prepare(
    provider: ModelProvider,
    download = false,
    sampling?: Sampling,
  ) {
    stop();
    lifetime = new AbortController();
    const { signal } = lifetime;
    let model: TextModel | undefined;
    try {
      if (!download) {
        state.setState({ kind: "checking" }, true);
        const status = await provider.availability(sampling);
        if (signal.aborted) return;
        if (status !== "available") {
          state.setState({ kind: status }, true);
          return;
        }
      }
      state.setState({ kind: "loading" }, true);
      model = await provider.open(
        signal,
        (fraction) => {
          if (!signal.aborted && state.getState().kind === "loading")
            state.setState(
              { kind: "loading", progress: Math.round(fraction * 100) },
              true,
            );
        },
        sampling,
      );
      signal.throwIfAborted();
      active = { model, signal };
      state.setState({ kind: "ready", sampling: model.sampling }, true);
      model = undefined;
    } catch (error) {
      if (!signal.aborted) {
        console.warn("LLM 人机准备失败", error);
        state.setState({ kind: "failed" }, true);
      }
    } finally {
      model?.close();
    }
  }
  function cancel() {
    stop();
    state.setState({ kind: "cancelled" }, true);
  }
  function controllerFor(rows?: DecisionStat[]): BotController {
    return async (request, signal) => {
      signal?.throwIfAborted();
      const current = active;
      const started = performance.now();
      const row: DecisionStat = {
        seat: request.state.seat,
        phase: request.prompt.kind,
        model: current?.model.name,
        ms: 0,
        outcome: "success",
        attempts: [],
      };
      function finish(outcome: Outcome) {
        if (!rows) return;
        row.ms = performance.now() - started;
        row.outcome = outcome;
        rows.push(row);
      }
      function cancelled() {
        finish("cancelled");
      }
      function report(action: ReturnType<typeof decideBasic>, source: string) {
        if (import.meta.env.DEV)
          console.info(
            `[LLM] ${request.state.seat + 1} 号位 · ${source} · ${action.kind === "draw" ? `摸 ${action.count} 张` : action.kind} · ${Math.round(performance.now() - started)} ms`,
          );
        return action;
      }
      if (!current) {
        finish("unavailable");
        return report(decideBasic(request), "基础人机回退（模型未就绪）");
      }
      signal?.addEventListener("abort", cancelled, { once: true });
      const combined = signal
        ? AbortSignal.any([signal, current.signal])
        : current.signal;
      try {
        let source = "LLM";
        const controller = languageBot(
          current.model,
          (fallback) => {
            row.outcome = fallback;
            if (!combined.aborted) state.setState({ fallback });
            const reasons = {
              timeout: "超时",
              invalid: "无效操作",
              failed: "调用失败",
            };
            source = `基础人机回退（${reasons[fallback]}）`;
          },
          timeoutMs,
          () => {
            source = "唯一操作";
            row.outcome = "forced";
          },
          style,
          context,
          rows ? row.attempts : undefined,
        );
        const action = await controller(request, combined);
        combined.throwIfAborted();
        finish(row.outcome);
        return report(action, source);
      } catch (error) {
        // 暂停和退出由会话处理。仅当玩家关闭或切换模型时，当前请求改由基础人机完成。
        signal?.throwIfAborted();
        if (current.signal.aborted && error === current.signal.reason) {
          finish("unavailable");
          return report(decideBasic(request), "基础人机回退（模型已关闭）");
        }
        throw error;
      } finally {
        signal?.removeEventListener("abort", cancelled);
      }
    };
  }
  return {
    state,
    stop,
    cancel,
    prepare,
    decide: controllerFor(),
    controllerFor,
    setTimeoutSeconds,
    test,
    setProfile,
  };
}

export const llmRuntime = createLlmRuntime();

export function configureModel(
  id: Settings["llmProvider"],
  download = false,
  sampling?: Sampling,
) {
  if (id === "browser") void llmRuntime.prepare(promptApi, download, sampling);
  else {
    llmRuntime.stop();
    serviceSettings.setState(
      id === "local"
        ? {
            ...initialService,
            ...servicePresets.ollama,
            preset: "ollama",
            local: true,
          }
        : initialService,
      true,
    );
  }
}
