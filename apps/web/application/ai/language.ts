import {
  type BotController,
  decideBasic,
  languageDecision,
} from "@gec/controllers";
import { skillTemplates } from "@gec/data/templates";
import * as Effect from "effect/Effect";
import { z } from "zod";
import { runTask } from "../../infrastructure/tasks";
import type { TextModel } from "./model";

const answer = z.strictObject({
  choice: z.int().nonnegative(),
  cards: z.array(z.int().nonnegative()),
});
function responseSchema(count: number, needsCards: boolean) {
  return {
    type: "object",
    required: ["choice", "cards"],
    additionalProperties: false,
    properties: {
      choice: {
        type: "integer",
        minimum: 0,
        maximum: count - 1,
        description: "所选候选操作的编号",
      },
      cards: {
        type: "array",
        items: { type: "integer", minimum: 0 },
        ...(!needsCards && { maxItems: 0 }),
        description: needsCards
          ? "所选牌的编号，无需选牌时填空数组"
          : "无需选牌，返回空数组",
      },
    },
  };
}

function decode(text: string) {
  try {
    return answer.safeParse(JSON.parse(text)).data;
  } catch {
    return undefined;
  }
}

export type FallbackReason = "timeout" | "invalid" | "failed";

export function languageBot(
  model: TextModel,
  onFallback: (reason: FallbackReason) => void,
  timeoutMs = 30000,
): BotController {
  return async (request, signal) => {
    signal?.throwIfAborted();
    const turn = languageDecision(
      request,
      (name) => skillTemplates.get(name)?.描述,
    );
    if (turn.kind === "forced") return turn.action;
    const generation = {
      prompt: turn.prompt,
      schema: responseSchema(turn.count, turn.needsCards),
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
      const output = decode(result.text);
      const action = output && turn.resolve(output.choice, output.cards);
      if (action) return action;
      onFallback("invalid");
    } else onFallback(result.reason);
    return decideBasic(request);
  };
}

// 部分浏览器接受语言选项却忽略它。用独立请求核验中文理解和结构化输出。
export async function verifyModel(model: TextModel, signal: AbortSignal) {
  const text = await model.generate(
    {
      prompt:
        "从候选牌中选择一张能恢复体力的牌。编号 0 为普通攻击，编号 1 为恢复一点体力的甜甜花酿鸡，编号 2 为闪避。只返回 JSON 对象，choice 填所选编号，cards 填空数组 []。",
      schema: responseSchema(3, false),
    },
    signal,
  );
  const output = decode(text);
  if (!output || output.choice > 2 || output.cards.length !== 0)
    return { kind: "invalidResponse", text } as const;
  if (output.choice !== 1) return { kind: "incompatible", text } as const;
  return { kind: "verified" } as const;
}
