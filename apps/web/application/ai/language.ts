import {
  actionConstraint,
  type BotController,
  decideBasic,
  languageDecision,
  parseModelAction,
} from "@gec/controllers";
import * as Effect from "effect/Effect";
import { runTask } from "../../infrastructure/tasks";
import type { TextModel } from "./model";

export type FallbackReason = "timeout" | "invalid" | "failed";

export function languageBot(
  model: TextModel,
  onFallback: (reason: FallbackReason) => void,
  timeoutMs = 30000,
  onForced?: () => void,
): BotController {
  return async (request, signal) => {
    signal?.throwIfAborted();
    const turn = languageDecision(request);
    if (turn.kind === "forced") {
      onForced?.();
      return turn.action;
    }
    const generation = {
      prompt: turn.prompt,
      schema: turn.schema,
    };
    const result = await runTask(
      Effect.tryPromise({
        try: (abort) => model.generate(generation, abort),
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
      onFallback("invalid");
    } else onFallback(result.reason);
    return decideBasic(request);
  };
}

// 只检查模型能否返回候选操作，不用单次选择判断对局能力。
const verificationOffers = [0, 1, 2].map((count) => ({
  action: { kind: "draw" as const, count },
}));

export const verificationRequest = {
  prompt: [
    "从 offers 中任选一个操作，只返回对应的 action 对象。",
    JSON.stringify({ offers: verificationOffers }),
  ].join("\n"),
  schema: actionConstraint(verificationOffers),
};

export async function verifyModel(model: TextModel, signal: AbortSignal) {
  const text = await model.generate(verificationRequest, signal);
  const action = parseModelAction(text);
  if (
    action?.kind !== "draw" ||
    !verificationOffers.some(
      ({ action: candidate }) => candidate.count === action.count,
    )
  )
    return { kind: "invalidResponse", text } as const;
  return { kind: "verified", text } as const;
}
