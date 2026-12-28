import {
  type BotController,
  decideBasic,
  languageDecision,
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
  style = "",
): BotController {
  return async (request, signal) => {
    signal?.throwIfAborted();
    const turn = languageDecision(request);
    if (turn.kind === "forced") {
      onForced?.();
      return turn.action;
    }
    const generation = {
      prompt: style ? [style, turn.prompt].join("\n") : turn.prompt,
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
