import type { BotController } from "../types";

// 只按请求类型设置延迟，避免通过等待时间泄露手牌。
export function withThinkingTime(
  decide: BotController,
  answerMs: number,
  actionMs: number,
): BotController {
  return async (request) => {
    const ms = request.prompt.kind === "answer" ? answerMs : actionMs;
    const delay = new Promise<void>((resolve) => setTimeout(resolve, ms));
    const [action] = await Promise.all([decide(request), delay]);
    return action;
  };
}
