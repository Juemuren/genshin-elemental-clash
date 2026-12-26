import { stories } from "@gec/data/stories";
import type { 关卡定义 } from "@gec/dsl/types/stories";
import * as Effect from "effect/Effect";
import { Storage } from "../infrastructure/services";
import type { MatchConfig } from "./record";
import type { BotType } from "./room";

export function storyConfig(mode: string, level: 关卡定义): MatchConfig {
  const bots: Record<number, BotType> = {};
  for (const [i, s] of level.座位.entries()) {
    if (s.控制 !== "玩家")
      bots[i] = s.控制 === "无为人机" ? "idleBot" : "basicBot";
  }
  return {
    mode,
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
export const readProgress = Effect.gen(function* () {
  const storage = yield* Storage;
  const completed: string[] = [];
  for (const level of stories)
    if ((yield* storage.getItem(key(level.编号))) === "1")
      completed.push(level.编号);
  return completed;
});
export function completeLevel(id: string) {
  return Effect.flatMap(Storage, (storage) => storage.setItem(key(id), "1"));
}
