import { elementCodes } from "../../data/encoding";
import type { 关卡定义 } from "../../data/types/stories";
import type { Mode } from "../engine/rules";
import type { State } from "../engine/types";

export function storyRules(level: 关卡定义): Partial<Mode> {
  return {
    roundLimit: level.轮数上限,
    initialize({ state }) {
      state.reactions = {};
      level.座位.forEach(({ 元素附着 }, seat) => {
        if (元素附着) state.fighters[seat].aura = elementCodes[元素附着];
      });
    },
    onReaction({ state }, source, target, name) {
      if (source !== 0 || target !== 1 || !state.reactions) return;
      state.reactions[name] = (state.reactions[name] ?? 0) + 1;
    },
    objectiveMet(state) {
      return level.通关条件.every(
        (c) =>
          c.类型 === "击败敌方" || (state.reactions?.[c.反应] ?? 0) >= c.次数,
      );
    },
  };
}
export function storyObjective(level: 关卡定义, state?: State) {
  return (
    (state ? `${level.编号} ${level.名称} · ` : "") +
    level.轮数上限 +
    " 轮内" +
    level.通关条件
      .map((c) =>
        c.类型 === "击败敌方"
          ? c.类型
          : "对敌方触发" +
            c.反应 +
            " " +
            (state?.reactions?.[c.反应] ?? 0) +
            "/" +
            c.次数,
      )
      .join("，")
  );
}
