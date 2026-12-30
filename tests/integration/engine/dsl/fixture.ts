import type { SkillTemplate } from "@gec/dsl";
import { 定义手牌, 花色点数对 } from "@gec/dsl";
import * as lang from "@gec/dsl/language";
import {
  createEngine as buildEngine,
  dealOpening,
  prepareGame,
  settle,
} from "@gec/engine";
import type { Resolution } from "@gec/engine/core";
import type { Rulebook } from "@gec/engine/rules";
import { registerSkills, takeCards } from "@gec/engine/testing";
import { type Card, requireAt } from "@gec/engine/types";
import { card, program, skill } from "../../../fixtures/templates";
export const rescueCard = card("甜甜花酿鸡");
export const steal = card("顺手牵羊");
export const cocoon = skill("冰蛹");
export const chalk = skill("白垩");
export const bloom = skill("风花");
export const rejudge = skill("改命");
export const thirst = skill("渴血");
export const dawn = skill("黎明");
export const gift = skill("卖萌");
export const mirror = skill("水镜");
export const burst = skill("无想");
export const bird = skill("巡翼");
export const cloud = skill("云来");
export const protect = skill("樱佑");
export const hunt = skill("眼狩");
export const oracle = program("占卜");
export const zhao = skill("昭理");
export const plan = skill("智谋");
export const exchange = skill("质变");

export type Fixture = Omit<Rulebook, "mode"> & {
  mode: Rulebook["mode"] & { initialize?: (game: Resolution) => void };
};
export function fixtureRules(input: Fixture) {
  const {
    mode: { initialize, ...mode },
    ...data
  } = input;
  return { rules: { ...data, mode }, initialize };
}
export function createEngine(input: Fixture, templates: SkillTemplate[] = []) {
  const { rules, initialize } = fixtureRules(input);
  const engine = buildEngine(rules, templates);
  if (!initialize) return engine;
  const registered = registerSkills(rules, templates);
  return {
    ...engine,
    async start(characters: readonly string[], seed: number) {
      const game = prepareGame(registered, characters, seed);
      initialize(game);
      return settle(dealOpening(game));
    },
  };
}

export const delayed = 定义手牌({
  名称: "测试延时牌",
  类型: "锦囊牌",
  子类型: "延时锦囊牌",
  变体: 花色点数对(["红桃", "红桃"], ["A"]),
  费用: 1,
  使用: {
    描述: "判定后减少 AP 并跳过摸牌阶段",
    触发: "自己的出牌阶段",
    目标: { 范围: "其它角色", 数量: 1 },
    效果: [
      lang.判定牌.按颜色({
        红色: [
          lang.对每名目标((角色) =>
            lang.顺序(
              lang.减少行动点(2, 角色),
              lang.跳过阶段(角色, "摸牌阶段"),
            ),
          ),
        ],
        黑色: [],
      }),
    ],
  },
});

export const responseCards = {
  格挡: { template: card("格挡") },
  闪避: { template: card("闪避") },
};

export const rules = {
  cards: { [delayed.名称]: { cost: 1, template: delayed } },
  characters: { a: { hp: 4, ap: 3, element: "pyro", skills: [] } },
  skills: {},
  statuses: {},
  points: {},
  rescueStatus: "濒死状态",

  reactions: {},
  deck: delayed.变体.map((_, index) => ({
    id: index + 1,
    instanceId: `${delayed.名称}-${index + 1}`,
    kind: delayed.名称,
    suit: "heart",
    rank: 1,
  })),
  mode: {
    initialHand: [1, 0],
    defeat: ["defeat", "victory"],
    surrenderRound: 3,
  },
} satisfies Rulebook;

export const sampleCard = requireAt(rules.deck, 0, "测试牌堆");
export function takeCard(game: Resolution) {
  return requireAt(takeCards(game, 1), 0, "测试摸牌");
}
export function twoCards(cards: readonly Card[]) {
  return [
    requireAt(cards, 0, "测试卡牌"),
    requireAt(cards, 1, "测试卡牌"),
  ] as const;
}
