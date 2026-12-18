import type { 关卡定义 } from "../../data/types/stories";
import type { State } from "../engine/types";
export function storyObjective(level: 关卡定义, state: State) {
  const enemies = state.fighters.filter(
    (_, i) => level.座位[i].控制 !== "玩家",
  );
  return {
    id: level.编号,
    name: level.名称,
    roundLimit: level.轮数上限,
    tasks: level.通关条件.map((condition, index) => {
      const reaction =
        condition.类型 === "触发元素反应" ? condition.反应 : undefined;
      const target =
        condition.类型 === "触发元素反应" ? condition.次数 : enemies.length;
      const count =
        reaction === undefined
          ? enemies.filter((f) => f.dead).length
          : (state.reactions?.[reaction] ?? 0);
      return { id: index, reaction, target, count: Math.min(count, target) };
    }),
  };
}
