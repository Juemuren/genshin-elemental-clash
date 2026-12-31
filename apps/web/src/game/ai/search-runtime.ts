import { decideBasic, type ObserveDecision } from "@gec/ai";
import { simulationDivision } from "@gec/content/mode-setup";
import {
  type BotController,
  type DecisionRequest,
  human,
} from "@gec/controllers";
import { createStore } from "zustand/vanilla";
import { type SearchProfile, searchDefaults } from "../preferences";
import type { SearchJob } from "./workers/search-worker";

export const searchSettings = createStore<{
  enabled: boolean;
  profile: SearchProfile;
}>(() => ({ enabled: false, profile: searchDefaults }));
export function configureSearch(
  settings: ReturnType<typeof searchSettings.getState>,
) {
  searchSettings.setState(settings);
}
export function supportsSearch(mode: string) {
  return (
    simulationDivision(mode) !== undefined && typeof Worker !== "undefined"
  );
}

// 一个后台线程只服务一局中的一个座位。取消时销毁线程，恢复后从新的可见请求开始。
export function searchController(
  profile: SearchProfile,
  observe?: ObserveDecision,
) {
  let worker: Worker | undefined;
  function close() {
    worker?.terminate();
    worker = undefined;
  }
  const expired = new Error("MCTS 决策超时");
  function ask(request: DecisionRequest, signal?: AbortSignal) {
    return new Promise<unknown>((resolve, reject) => {
      worker ??= new Worker(
        new URL("./workers/search-worker.ts", import.meta.url),
        {
          type: "module",
        },
      );
      const active = worker;
      const ms = profile.seconds * 1000;
      const timeout = setTimeout(() => fail(expired), ms);
      function clean() {
        clearTimeout(timeout);
        signal?.removeEventListener("abort", cancel);
        active.onmessage = active.onerror = active.onmessageerror = null;
      }
      function fail(error: unknown) {
        clean();
        close();
        reject(error);
      }
      function cancel() {
        fail(signal?.reason);
      }
      signal?.addEventListener("abort", cancel, { once: true });
      active.onerror = fail;
      active.onmessageerror = fail;
      active.onmessage = ({ data }) => {
        clean();
        if (data?.metrics) observe?.(data.metrics);
        if (import.meta.env.DEV)
          console.info(
            "[MCTS]",
            data?.decision?.kind,
            data?.decision?.iterations,
          );
        resolve(data?.action);
      };
      try {
        active.postMessage({
          request,
          profile,
          deadline: performance.timeOrigin + performance.now() + ms * 0.95,
        } satisfies SearchJob);
      } catch (error) {
        fail(error);
      }
    });
  }
  const decide: BotController = async (request, signal) => {
    signal?.throwIfAborted();
    function fallback(reason: "timeout" | "error") {
      observe?.({
        timing: request.state.seat === request.state.turn ? "turn" : "response",
        advances: 0,
        iterations: 0,
        replay: "none",
        fallback: reason,
      });
      return decideBasic(request);
    }
    if (
      !supportsSearch(request.state.mode) ||
      !searchSettings.getState().enabled
    )
      return fallback("error");
    try {
      const action = human(request)(await ask(request, signal));
      signal?.throwIfAborted();
      if (action) return action;
      throw new Error("MCTS 未返回合法操作");
    } catch (error) {
      signal?.throwIfAborted();
      close();
      console.warn("MCTS 本次改用基础人机", error);
      return fallback(error === expired ? "timeout" : "error");
    }
  };
  return { decide, close };
}
