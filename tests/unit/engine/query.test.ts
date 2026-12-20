import { expect, test } from "vitest";
import {
  queries,
  从自己,
  伤害,
  减少,
  响应牌为,
  增加,
  攻击牌,
  生命,
  禁止,
  计算,
  设为,
} from "../../../packages/dsl/language/query";
import { query } from "../../../packages/engine/query";

const facts = { hp: 4, ap: 3, self: "甲", available: 10, playDamage: 0 };

test("同项修正按顺序取首个匹配项，按方向限定查询，边界包含阈值", () => {
  const rules = queries.parse(
    JSON.parse(
      JSON.stringify([
        计算("距离", 设为(1), 从自己, 生命.至多(4)),
        计算("距离", 减少(1), 从自己),
        计算("伤害", 减少(伤害.整除(2))),
      ]),
    ),
  );
  const distance = { 种类: "计算距离", 从: "甲", 目标: "乙" } as const;
  expect(query(rules, distance, { ...facts, hp: -1 })).toEqual({ 设为: 1 });
  expect(query(rules, distance, facts)).toEqual({ 设为: 1 });
  expect(query(rules, distance, { ...facts, hp: 5 })).toEqual({ 增减: -1 });
  expect(query(rules, distance, { ...facts, self: "乙" })).toBeUndefined();
  expect(
    query(rules, { 种类: "计算伤害", 角色: "甲", 点数: 5 }, facts),
  ).toEqual({ 增减: -2 });
});
test("注册拒绝跨事件读取与错误结果种类", () => {
  for (const rule of [
    计算("费用", 增加(伤害)),
    计算("距离", 增加(1), 响应牌为("格挡")),
    禁止("跳过阶段", 攻击牌),
    { ...计算("费用", 减少(1)), 结果: "禁止" },
  ])
    expect(queries.safeParse([rule]).success).toBe(false);
});

import { cardRequirement } from "../../../packages/dsl/language/cards";
import { cardGroups } from "../../../packages/engine/dsl";

test("选牌条件经 JSON 往返后先过滤再按指定字段分组，保留组内顺序", () => {
  const rule = cardRequirement.parse(
    JSON.parse(
      JSON.stringify({ 每张: { 花色属于: ["黑桃", "梅花"] }, 同组: "颜色" }),
    ),
  );
  const suits = ["梅花", "红桃", "黑桃"] as const;
  expect(
    cardGroups(
      [0, 1, 2],
      (i) => ({
        名称: "普通攻击",
        花色: suits[i],
        点数: "K",
        颜色: i === 1 ? "红色" : "黑色",
      }),
      rule,
    ),
  ).toEqual([{ key: "黑色", cards: [0, 2] }]);
});
