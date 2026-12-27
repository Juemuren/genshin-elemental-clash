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
  | { kind: "invalidResponse" | "incompatible"; text: string }
  | { kind: "loading"; progress?: number }
  | { kind: "ready"; fallback?: FallbackReason };

type ProviderId = Exclude<Settings["botProvider"], "none">;
const providers: Record<ProviderId, ModelProvider> = { browser: promptApi };

export function createRuntime() {
  const state = createStore<Status>(() => ({ kind: "off" }));
  let lifetime: AbortController | undefined;
  let active:
    | { model: TextModel; controller: BotController; signal: AbortSignal }
    | undefined;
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
      const controller = languageBot(session, (fallback) => {
        if (!signal.aborted) state.setState({ fallback });
      });
      active = { model: session, controller, signal };
      model = undefined;
      state.setState({ kind: "ready" }, true);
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
    if (!current) return decideBasic(request);
    const combined = signal
      ? AbortSignal.any([signal, current.signal])
      : current.signal;
    try {
      const action = await current.controller(request, combined);
      combined.throwIfAborted();
      return action;
    } catch (error) {
      // 暂停和退出由会话处理。仅当玩家关闭或切换模型时，当前请求改由基础人机完成。
      signal?.throwIfAborted();
      if (current.signal.aborted && error === current.signal.reason)
        return decideBasic(request);
      throw error;
    }
  };
  return { state, stop, cancel, prepare, decide };
}

export const advanced = createRuntime();

export function configureModel(id: Settings["botProvider"], download = false) {
  if (id === "none") advanced.stop();
  else void advanced.prepare(providers[id], download);
}
