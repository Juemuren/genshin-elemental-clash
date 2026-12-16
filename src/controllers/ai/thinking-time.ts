import * as Effect from "effect/Effect";
import type { Action } from "../../engine/types";
import { runTask } from "../../infrastructure/tasks";
import type { BotController, DecisionRequest } from "../types";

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

type DecisionTask = Effect.Effect<Action, ControllerFailure>;
const decisionProgram = Symbol("decisionProgram");
type Scheduled = BotController & {
  [decisionProgram]?: (request: DecisionRequest) => DecisionTask;
};

function program(
  controller: Scheduled,
  request: DecisionRequest,
): DecisionTask {
  if (controller[decisionProgram]) return controller[decisionProgram](request);
  return Effect.tryPromise({
    try: async (signal) => controller(request, signal),
    catch: (cause) => new ControllerFailure(cause),
  });
}

// 整个决策共用一个运行边界，取消同时释放计时器和可中断的控制器。
export async function runController(
  controller: BotController,
  request: DecisionRequest,
  signal?: AbortSignal,
): Promise<Action> {
  return runTask(program(controller, request), signal);
}

// 只按请求类型设置延迟，避免通过等待时间泄露手牌。
export function withThinkingTime(
  decide: BotController,
  answerMs: number,
  actionMs: number,
): BotController {
  const timed: Scheduled = (request, signal) =>
    runController(timed, request, signal);
  timed[decisionProgram] = (request) =>
    Effect.gen(function* () {
      const ms = request.prompt.kind === "answer" ? answerMs : actionMs;
      const [action] = yield* Effect.all(
        [program(decide, request), Effect.sleep(ms)],
        { concurrency: 2 },
      );
      return action;
    });
  return timed;
}
