import type { DuelRules } from "@gec/controllers";
import { createExecution } from "../execution";

// 只共享公开的角色配置，模拟有独立的执行器和局面。
export function duelRules(characters: readonly [string, string]): DuelRules {
  const { request, act } = createExecution(
    "单挑模式",
    {
      座位: characters.map((character, seat) => ({
        character,
        local: seat === 0,
      })),
    },
    { continueAfterElimination: true },
  );
  return {
    request(state) {
      if (state.result) return;
      const current = request(state, state.decision?.seat ?? state.turn);
      if (!current) throw new Error("模拟缺少决策");
      return current;
    },
    async advance(state, action) {
      const result = await act(
        state,
        state.decision?.seat ?? state.turn,
        action,
      );
      if (!result.ok) throw new Error(JSON.stringify(result.error));
      return result.state;
    },
  };
}
