import { type BotController, decideBasic } from "@gec/controllers";
import * as Effect from "effect/Effect";
import { createStore } from "zustand/vanilla";
import { promptApi } from "../../infrastructure/prompt-api";
import { runTask } from "../../infrastructure/tasks";
import type { Settings } from "../settings";
import { type FallbackReason, languageBot, verifyModel } from "./language";
import type { Availability, ModelProvider, TextModel } from "./model";

type Status =
  | {
      kind:
        | "off"
        | "checking"
        | Exclude<Availability, "available">
        | "verifying"
        | "verificationFailed"
        | "failed"
        | "cancelled";
    }
  | { kind: "invalidResponse"; text: string }
  | { kind: "loading"; progress?: number }
  | { kind: "ready"; text: string; fallback?: FallbackReason };

type ProviderId = Exclude<Settings["botProvider"], "none">;
const providers: Record<ProviderId, ModelProvider> = { browser: promptApi };

export function createRuntime() {
  const state = createStore<Status>(() => ({ kind: "off" }));
  let timeoutMs = 30000;
  function setTimeoutSeconds(seconds: Settings["botTimeout"]) {
    timeoutMs = Number(seconds) * 1000;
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

  async function prepare(provider: ModelProvider, download = false) {
    stop();
    lifetime = new AbortController();
    const { signal } = lifetime;
    let model: TextModel | undefined;
    try {
      if (!download) {
        state.setState({ kind: "checking" }, true);
        const status = await provider.availability();
        if (signal.aborted) return;
        if (status !== "available") {
          state.setState({ kind: status }, true);
          return;
        }
      }
      state.setState({ kind: "loading" }, true);
      model = await provider.open(signal, (fraction) => {
        if (!signal.aborted && state.getState().kind === "loading")
          state.setState(
            { kind: "loading", progress: Math.round(fraction * 100) },
            true,
          );
      });
      signal.throwIfAborted();
      state.setState({ kind: "verifying" }, true);
      const session = model;
      const verification = await runTask(
        Effect.tryPromise((abort) => verifyModel(session, abort)).pipe(
          Effect.timeout(30000),
        ),
        signal,
      );
      signal.throwIfAborted();
      if (verification.kind !== "verified") {
        state.setState(verification, true);
        return;
      }
      active = { model: session, signal };
      model = undefined;
      state.setState({ kind: "ready", text: verification.text }, true);
    } catch (error) {
      if (!signal.aborted) {
        console.warn("高级人机准备失败", error);
        state.setState({ kind: model ? "verificationFailed" : "failed" }, true);
      }
    } finally {
      model?.close();
    }
  }
  function cancel() {
    stop();
    state.setState({ kind: "cancelled" }, true);
  }
  const decide: BotController = async (request, signal) => {
    signal?.throwIfAborted();
    const current = active;
    const started = performance.now();
    function report(action: ReturnType<typeof decideBasic>, source: string) {
      if (import.meta.env.DEV)
        console.info(
          `[高级人机] ${request.state.seat + 1} 号位 · ${source} · ${action.kind === "draw" ? `摸 ${action.count} 张` : action.kind} · ${Math.round(performance.now() - started)} ms`,
        );
      return action;
    }
    if (!current)
      return report(decideBasic(request), "基础人机回退（模型未就绪）");
    const combined = signal
      ? AbortSignal.any([signal, current.signal])
      : current.signal;
    try {
      let source = "LLM";
      const controller = languageBot(
        current.model,
        (fallback) => {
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
        },
      );
      const action = await controller(request, combined);
      combined.throwIfAborted();
      return report(action, source);
    } catch (error) {
      // 暂停和退出由会话处理。仅当玩家关闭或切换模型时，当前请求改由基础人机完成。
      signal?.throwIfAborted();
      if (current.signal.aborted && error === current.signal.reason)
        return report(decideBasic(request), "基础人机回退（模型已关闭）");
      throw error;
    }
  };
  return { state, stop, cancel, prepare, decide, setTimeoutSeconds };
}

export const advanced = createRuntime();

export function configureModel(id: Settings["botProvider"], download = false) {
  if (id === "none") advanced.stop();
  else void advanced.prepare(providers[id], download);
}
