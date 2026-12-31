import { decideBasic } from "@gec/ai";
import type { BotController } from "@gec/controllers";
import { createStore } from "zustand/vanilla";
import type { Settings } from "../preferences";
import { chatCompletion, chatEndpoint } from "./chat-completions";
import { decisionHistory } from "./history";
import { languageBot } from "./language";
import type { DecisionStat, FallbackReason, Outcome } from "./llm-statistics";
import type {
  Availability,
  Generation,
  ModelProvider,
  Sampling,
  SamplingCapabilities,
  TextModel,
} from "./model";
import { battlePrompt, battleStyles, chatPrompt } from "./presets";
import { promptApi } from "./prompt-api";
import {
  availablePresets,
  defaultLocalPreset,
  type Effort,
  generationParameters,
  type PresetId,
  type ServicePreset,
  servicePresets,
} from "./service-presets";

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
  if (preset === current || !availablePresets(local).includes(preset)) return;
  llmRuntime.stop();
  serviceSettings.setState(
    { ...initialService, ...servicePresets[preset], local, preset },
    true,
  );
}
export function serviceConfig(draft: typeof initialService) {
  const { base, key, model, temperature, effort, tokenLimit } = draft;
  const parameters = generationParameters(
    draft,
    effort,
    temperature,
    tokenLimit,
  );
  if (
    !parameters ||
    !chatEndpoint(base, draft.local) ||
    !model.trim() ||
    (!draft.local && !key.trim())
  )
    return;
  return {
    local: draft.local,
    base,
    ...parameters,
    jsonMode: draft.jsonMode,
    key,
    model,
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
  let battleStyle: string = battleStyles.sport;
  let context: Settings["llmProfile"]["context"] = "auto";
  let memory = true;
  let chatStyle: string | undefined;
  function setProfile(profile: Settings["llmProfile"]) {
    context = profile.context;
    memory = profile.memory;
    chatStyle = chatPrompt(profile);
    battleStyle = battlePrompt(profile);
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
  function createController(match?: {
    rows: DecisionStat[];
    sendChat?: (seat: number, text: string) => void;
  }) {
    const rows = match?.rows;
    let session:
      | {
          seat: number;
          source: NonNullable<typeof active>;
          model: TextModel;
          history?: ReturnType<typeof decisionHistory>;
        }
      | undefined;
    let pending:
      | {
          request: Parameters<BotController>[0];
          outcome: Outcome;
          message?: string;
        }
      | undefined;
    function close() {
      if (!session) return;
      session.source.signal.removeEventListener("abort", close);
      if (session.model !== session.source.model) session.model.close();
      session = undefined;
      pending = undefined;
    }
    const applied: NonNullable<BotController["applied"]> = (
      request,
      action,
      after,
    ) => {
      if (pending?.request !== request) return;
      const { message, outcome } = pending;
      pending = undefined;
      session?.history?.record(request, action, after, outcome);
      if (message && chatStyle !== undefined)
        match?.sendChat?.(request.state.seat, message);
    };
    const decide: BotController = async (request, signal) => {
      signal?.throwIfAborted();
      pending = undefined;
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
      // 固定资料始终可复用。只有开启对局记忆时才记录操作。
      if (
        session &&
        (session.source !== current || session.seat !== request.state.seat)
      )
        close();
      if (match && !session) {
        session = {
          seat: request.state.seat,
          source: current,
          // 即使服务无原生会话，也按座位隔离超限记录。
          model: current.model.forSeat?.() ?? {
            generate: (...args) => current.model.generate(...args),
            fits: current.model.fits?.bind(current.model),
            close() {},
          },
        };
        current.signal.addEventListener("abort", close, { once: true });
      }
      if (session) {
        if (memory) session.history ??= decisionHistory();
        else session.history = undefined;
      }
      signal?.addEventListener("abort", cancelled, { once: true });
      const combined = signal
        ? AbortSignal.any([signal, current.signal])
        : current.signal;
      try {
        let source = "LLM";
        let message: string | undefined;
        const controller = languageBot(
          session?.model ?? current.model,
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
          battleStyle,
          context,
          rows ? row.attempts : undefined,
          session ? (session.history?.read(request.state) ?? []) : undefined,
          chatStyle === undefined
            ? undefined
            : {
                chatStyle,
                receive(text) {
                  message = text;
                },
              },
        );
        const action = await controller(request, combined);
        combined.throwIfAborted();
        if (session) pending = { request, outcome: row.outcome, message };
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
    return Object.assign(decide, { applied, close });
  }
  return {
    state,
    stop,
    cancel,
    prepare,
    decide: createController(),
    controllerFor: (
      rows: DecisionStat[],
      sendChat?: (seat: number, text: string) => void,
    ) => createController({ rows, sendChat }),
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
            ...servicePresets[defaultLocalPreset],
            preset: defaultLocalPreset,
            local: true,
          }
        : initialService,
      true,
    );
  }
}

export function dismissFallback() {
  llmRuntime.state.setState({ fallback: undefined });
}
export function stopModel() {
  llmRuntime.stop();
  serviceSettings.setState({ key: "" });
}
