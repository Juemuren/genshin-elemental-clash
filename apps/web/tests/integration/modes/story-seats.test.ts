import { stories } from "@gec/data/stories";
import { requireAt } from "@gec/engine/types";
import { expect, it, vi } from "vitest";
import { createMatch } from "../../../src/application/match/session";
import { matchStore } from "../../../src/application/match/store";
import { decodeSave } from "../../../src/application/saves";
import { storyConfig } from "../../../src/application/story";

vi.mock("@gec/data/stories", async () => {
  const { 定义关卡 } = await import("@gec/dsl/types/stories");
  const player = {
    角色: "迪卢克",
    控制: "玩家",
    HP: 4,
    AP: 6,
    SP: 0,
    手牌: [],
    装备区: [],
    判定区: [],
  } as const;
  const bot = {
    ...player,
    角色: "木桩",
    控制: "无为人机",
    HP: 3,
    AP: 0,
  } as const;
  return {
    stories: [
      定义关卡({
        编号: "2-1",
        名称: "双人协作",
        种子: 12345,
        轮数上限: 2,
        座位: [
          player,
          { ...player, AP: 2, SP: 3, 手牌: ["元素攻击"], 装备区: ["雨帘剑"] },
          { ...bot, 元素附着: "冰" },
          { ...bot, 控制: "基础人机", 判定区: ["摸鱼真好"] },
        ],
        牌堆顶: ["格挡"],
        通关条件: [
          { 类型: "击败敌方" },
          { 类型: "触发元素反应", 反应: "融化反应", 次数: 1 },
        ],
      }),
    ],
  };
});
it("保存所有座位的初始区域与控制类型，第二名玩家击败一名敌人后继续游戏", async () => {
  const config = storyConfig("故事模式", requireAt(stories, 0, "关卡"));
  expect(config.bots).toEqual({ 2: "idleBot", 3: "basicBot" });
  const store = matchStore.getState;
  try {
    await store().start(config);
    const initial = store().snapshot()?.state;
    expect(initial?.fighters[0]?.hand).toEqual([]);
    expect(initial?.fighters[1]).toMatchObject({
      hp: 4,
      ap: 2,
      sp: 3,
      piles: { 装备区: [{ kind: "雨帘剑" }] },
    });
    expect(initial?.fighters[3]?.piles.判定区).toMatchObject([
      { kind: "摸鱼真好" },
    ]);
    expect(initial?.deck[0]?.kind).toBe("格挡");
    await store().submit({ kind: "draw", count: 0 });
    await store().submit({ kind: "end" });
    expect(store().game?.seat).toBe(1);
    await store().submit({ kind: "draw", count: 0 });
    const card = store().game?.player.hand[0];
    if (!card) throw new Error("缺少攻击牌");
    await store().submit({ kind: "play", card: card.id, target: 2 });
    expect(store().game?.result).toBeUndefined();
    expect(store().game?.objective).toMatchObject({
      tasks: [
        { count: 1, target: 2 },
        { count: 1, target: 1 },
      ],
    });
    const snapshot = store().snapshot();
    expect(await decodeSave(JSON.stringify(snapshot))).toEqual(snapshot);
  } finally {
    store().leave();
  }
});
it("多名玩家阵营角色存活时可投降", async () => {
  const { mode, setup, seed } = storyConfig(
    "故事模式",
    requireAt(stories, 0, "关卡"),
  );
  const match = createMatch(mode, setup);
  const { state } = await match.start(seed);
  expect(
    (await match.dispatch(state, { kind: "surrender" })).state.result,
  ).toBe("defeat");
});
