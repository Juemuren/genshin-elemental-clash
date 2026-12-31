import { decideBasic, decideIdle } from "@gec/ai";
import type { BotController, DecisionRequest } from "@gec/controllers/types";
import type { Action } from "@gec/engine/types";
import * as Context from "effect/Context";
import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";
import { runTask } from "../../shared/runtime/tasks";

export class ControllerFailure extends Error {
  readonly _tag = "ControllerFailure";
  constructor(
    cause: unknown,
    reason: "exception" | "invalidAction" = "exception",
  ) {
    super(
      reason === "invalidAction" ? "控制器返回非法操作" : "控制器执行失败",
      { cause },
    );
  }
}

export class DecisionServices extends Context.Service<
  DecisionServices,
  {
    decide: (
      controller: BotController,
      request: DecisionRequest,
    ) => Effect.Effect<Action, ControllerFailure>;
    wait: (ms: number) => Effect.Effect<void>;
  }
>()("clash/DecisionServices") {}

export const liveDecisions = Layer.succeed(DecisionServices, {
  decide: (controller, request) =>
    Effect.tryPromise({
      try: async (signal) => controller(request, signal),
      catch: (cause) => new ControllerFailure(cause),
    }),
  wait: (ms) => Effect.sleep(ms),
});

const timing = Symbol("timing");
type Scheduled = BotController & {
  [timing]?: { decide: BotController; answerMs: number; actionMs: number };
};

export function decision(
  controller: Scheduled,
  request: DecisionRequest,
  speed = 1,
): Effect.Effect<Action, ControllerFailure, DecisionServices> {
  return Effect.gen(function* () {
    const services = yield* DecisionServices;
    const schedule = controller[timing];
    if (!schedule) return yield* services.decide(controller, request);
    const ms =
      request.prompt.kind === "answer" ? schedule.answerMs : schedule.actionMs;
    const [action] = yield* Effect.all(
      [decision(schedule.decide, request), services.wait(ms / speed)],
      { concurrency: 2 },
    );
    return action;
  });
}

// 整个决策共用一个运行边界，取消同时释放计时器和可中断的控制器。
export async function runController(
  controller: BotController,
  request: DecisionRequest,
  signal?: AbortSignal,
  services: Layer.Layer<DecisionServices> = liveDecisions,
  speed = 1,
): Promise<Action> {
  return runTask(
    Effect.provide(decision(controller, request, speed), services),
    signal,
  );
}

// 只按请求类型设置延迟，避免通过等待时间泄露手牌。
export function withThinkingTime(
  decide: BotController,
  answerMs: number,
  actionMs: number,
): BotController {
  const timed: Scheduled = (request, signal) =>
    runController(timed, request, signal);
  timed[timing] = { decide, answerMs, actionMs };
  return timed;
}

export const basic = withThinkingTime(decideBasic, 1000, 1500);
export const idle = withThinkingTime(decideIdle, 1000, 1500);
