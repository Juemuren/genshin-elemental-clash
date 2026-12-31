import { languageDecision } from "@gec/ai";
import { createExecution } from "../execution/execution";
import type { Settings } from "../preferences";
import { battlePrompt, chatPrompt } from "./presets";

// 固定候选顺序和自动档位，避免模型容量或摸牌洗牌改变对照输入。
export async function decisionSample(profile: Settings["llmProfile"]) {
  const { renderPrompt } = await import("./prompt");
  const { context } = profile;
  const match = createExecution("单挑模式", {
    座位: [
      { character: "琴", local: true },
      { character: "迪卢克", local: false },
    ],
  });
  const { state } = await match.engine.start(42);
  const request = match.request(state, 0);
  if (!request) throw new Error("缺少样本决策");
  const turn = languageDecision(request, profile.chat);
  if (turn.kind === "forced") throw new Error("样本没有可选操作");
  return {
    ...renderPrompt(
      turn.data,
      battlePrompt(profile),
      context === "auto" ? "focused" : context,
      undefined,
      chatPrompt(profile),
    ),
    schema: turn.schema,
    async accepts(text: string) {
      const action = turn.resolve(text);
      if (!action) return false;
      return (await match.act(structuredClone(state), 0, action)).ok;
    },
  };
}
