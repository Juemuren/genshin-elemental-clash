import {
  type BotController,
  decideBasic,
  languageDecision,
  parseModelAction,
} from "@gec/controllers";
import * as Effect from "effect/Effect";
import * as Random from "effect/Random";
import { runSync, runTask } from "../../infrastructure/tasks";
import { contextLevels, type Settings } from "../settings";
import type { GenerationObserver, TextModel } from "./model";
import { type Detail, renderPrompt } from "./prompt";
import type { Attempt } from "./statistics";

const measurement = {
  full: { preflight: true, requiredInAuto: true },
  focused: { preflight: true, requiredInAuto: false },
  core: { preflight: true, requiredInAuto: false },
  minimal: { preflight: false, requiredInAuto: false },
} satisfies Record<Detail, { preflight: boolean; requiredInAuto: boolean }>;
export type FallbackReason = "timeout" | "invalid" | "failed";

// 同一模型会话内避开已经被拒绝的同档或更长输入，换模型后重新评估。
const rejected = new WeakMap<TextModel, Map<Detail, number>>();

export function languageBot(
  model: TextModel,
  onFallback: (reason: FallbackReason) => void,
  timeoutMs = 30000,
  onForced?: () => void,
  style = "",
  context: Settings["botProfile"]["context"] = "auto",
  attempts?: Attempt[],
): BotController {
  return async (request, signal) => {
    signal?.throwIfAborted();
    // 同一决策的提示词和输出约束共用一次洗牌，降档时保持顺序。
    let input = request;
    if (request.prompt.kind === "draw" && request.offers.length > 1) {
      const [first, ...rest] = runSync(Random.shuffle(request.offers));
      if (first) input = { ...request, offers: [first, ...rest] };
    }
    const turn = languageDecision(input);
    if (turn.kind === "forced") {
      onForced?.();
      return turn.action;
    }
    const result = await runTask(
      Effect.tryPromise({
        try: async (abort) => {
          const limits = rejected.get(model) ?? new Map<Detail, number>();
          const start = context === "auto" ? 0 : contextLevels.indexOf(context);
          for (const detail of contextLevels.slice(start)) {
            abort.throwIfAborted();
            const { preflight, requiredInAuto } = measurement[detail];
            const requireMeasurement = context === "auto" && requiredInAuto;
            if (requireMeasurement && !model.fits) continue;
            const prompt = renderPrompt(turn.data, style, detail);
            const generation = { prompt, schema: turn.schema };
            if (preflight) {
              const limit = limits.get(detail);
              if (limit !== undefined && prompt.length >= limit) {
                attempts?.push({ detail, status: "cached" });
                continue;
              }
              const fits = await model.fits?.(generation, abort);
              abort.throwIfAborted();
              if (fits === false || (requireMeasurement && !fits)) {
                attempts?.push({ detail, status: "capacity" });
                continue;
              }
            }
            const attempt: Attempt = { detail, status: "sent" };
            attempts?.push(attempt);
            try {
              if (!attempts) return await model.generate(generation, abort);
              const observer: GenerationObserver = {
                usage: (value) => {
                  if (!abort.aborted) attempt.usage = value;
                },
              };
              if (import.meta.env.DEV) {
                attempt.debug = { ...generation };
                observer.request = (value) => {
                  attempt.debug = value;
                };
                observer.response = (text) => {
                  if (attempt.debug) attempt.debug.response = text;
                };
              }
              const text = await model.generate(generation, abort, observer);
              abort.throwIfAborted();
              if (import.meta.env.DEV && attempt.debug)
                attempt.debug.response ??= text;
              return text;
            } catch (error) {
              abort.throwIfAborted();
              if (import.meta.env.DEV && attempt.debug)
                attempt.debug.error =
                  error instanceof Error ? error.name : "Error";
              const info = {
                detail,
                characters: prompt.length,
                phase: request.prompt.kind,
              };
              if (
                error instanceof Error &&
                error.name === "QuotaExceededError" &&
                preflight
              ) {
                limits.set(detail, prompt.length);
                attempt.status = "overflow";
                rejected.set(model, limits);
                if (import.meta.env.DEV)
                  console.info("[高级人机] 缩短上下文", info);
                continue;
              }
              console.warn("[高级人机] 模型调用失败", info, error);
              throw error;
            }
          }
          throw new Error("缺少可用提示词");
        },
        catch: () => "failed" as const,
      }).pipe(
        Effect.timeoutOrElse({
          duration: timeoutMs,
          orElse: () => Effect.fail("timeout" as const),
        }),
        Effect.match({
          onFailure: (reason) => ({ reason }),
          onSuccess: (text) => ({ text }),
        }),
      ),
      signal,
    );
    signal?.throwIfAborted();
    if ("text" in result) {
      const action = turn.resolve(result.text);
      if (action) return action;
      if (import.meta.env.DEV) {
        const debug = attempts?.at(-1)?.debug;
        if (debug)
          debug.error = parseModelAction(result.text)
            ? "操作不在候选中或选牌、分组不合法"
            : "回复不是合法的操作 JSON";
      }
      onFallback("invalid");
    } else onFallback(result.reason);
    return decideBasic(request);
  };
}
