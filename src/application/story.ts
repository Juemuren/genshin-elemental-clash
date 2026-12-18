import { stories } from "../../data/stories";
import type { 关卡定义 } from "../../data/types/stories";
import type { MatchConfig } from "./record";
import type { BotType } from "./room";

export function storyConfig(level: 关卡定义): MatchConfig {
  const bots: Record<number, BotType> = {};
  for (const [i, s] of level.座位.entries()) {
    if (s.控制 !== "玩家")
      bots[i] = s.控制 === "无为人机" ? "idleBot" : "basicBot";
  }
  return {
    mode: "故事模式",
    seed: level.种子,
    setup: {
      关卡: level.编号,
      座位: level.座位.map((s) => ({
        character: s.角色,
        local: s.控制 === "玩家",
      })),
    },
    bots,
  };
}
const key = (id: string) => `clash:story:${id}`;
export function readProgress(storage: Pick<Storage, "getItem"> = localStorage) {
  return stories
    .filter((s) => storage.getItem(key(s.编号)) === "1")
    .map((s) => s.编号);
}
export function completeLevel(id: string) {
  localStorage.setItem(key(id), "1");
}
