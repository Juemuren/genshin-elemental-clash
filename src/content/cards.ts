import * as z from "zod";
import { type CardRule, cardTargets } from "../engine/rules";
import type { Card } from "../engine/types";
import { contentName } from "./load-content";

export type { Card } from "../engine/types";

const suits = {
  梅花: "club",
  黑桃: "spade",
  方片: "diamond",
  红桃: "heart",
} as const;
export type Suit = (typeof suits)[keyof typeof suits];
export const isBlack = (suit: string) => suit === "club" || suit === "spade";
const ranks = [
  "A",
  "2",
  "3",
  "4",
  "5",
  "6",
  "7",
  "8",
  "9",
  "10",
  "J",
  "Q",
  "K",
];

const faceSchema = z
  .templateLiteral([z.enum(["梅花", "黑桃", "方片", "红桃"]), z.enum(ranks)])
  .transform((face) => ({
    suit: suits[face.slice(0, 2) as keyof typeof suits],
    rank: ranks.indexOf(face.slice(2)) + 1,
  }));

const points = z.number().int().positive();
const playSchema = z.union([
  z.strictObject({
    目标: z.literal("攻击范围内的一名其他角色"),
    效果: z.enum(["造成物理伤害", "造成自身元素伤害"]),
    点数: points,
  }),
  z.strictObject({
    目标: z.literal("自己"),
    效果: z.enum(["回复行动点", "回复生命"]),
    点数: points,
  }),
]);

const cardSchema = z.strictObject({
  类别: z.enum(["攻击牌", "防御牌", "恢复牌"]),
  费用: z.number().int().nonnegative(),
  使用: z
    .strictObject({
      出牌阶段: playSchema.optional(),
      受到有来源伤害后: z
        .strictObject({
          目标: z.literal("伤害来源"),
          效果: z.literal("减少此次伤害"),
          点数: points,
        })
        .optional(),
    })
    .optional(),
  打出: z
    .strictObject({
      成为攻击牌目标后: z
        .strictObject({
          效果: z.literal("取消自身目标"),
        })
        .optional(),
      角色濒死时: z
        .strictObject({
          范围: z.enum(["仅自己", "任意角色"]),
          效果: z.literal("回复濒死角色生命"),
          点数: points,
        })
        .optional(),
    })
    .optional(),
  牌面: z.array(faceSchema).min(1),
  说明: z.string(),
});

function playRule(
  declaration: z.infer<typeof playSchema>,
): NonNullable<CardRule["use"]>["play"] {
  const { 目标: target, 效果: effect, 点数: amount } = declaration;
  return {
    canTarget:
      target === "自己" ? cardTargets.self : cardTargets.opponentInRange,
    resolve(game, seat, target) {
      switch (effect) {
        case "造成物理伤害":
          game.attack({ source: seat, target, amount });
          break;
        case "造成自身元素伤害":
          game.attack({
            source: seat,
            target,
            amount,
            element: game.character(seat).element,
          });
          break;
        case "回复行动点":
          game.restoreAP(target, amount);
          break;
        case "回复生命":
          game.heal(target, amount);
          break;
      }
    },
  };
}

const files = import.meta.glob("./cards/*.json", {
  eager: true,
  import: "default",
});
const definitions = Object.keys(files)
  .sort()
  .map((path) => {
    const parsed = cardSchema.safeParse(files[path]);
    if (!parsed.success) throw new Error(`${path}: ${parsed.error.message}`);
    return { name: contentName(path), ...parsed.data };
  });

export const cardText = Object.fromEntries(
  definitions.map(({ name, 说明 }) => [name, { name, description: 说明 }]),
);

export const cards = Object.fromEntries(
  definitions.map((definition) => {
    const play = definition.使用?.出牌阶段;
    const guard = definition.使用?.受到有来源伤害后;
    const dodge = definition.打出?.成为攻击牌目标后;
    const rescue = definition.打出?.角色濒死时;
    const rule: CardRule = {
      cost: definition.费用,
      attack: definition.类别 === "攻击牌",
      use: {
        play: play && playRule(play),
        duringDamage: guard && { reduce: guard.点数 },
      },
      respond: {
        whenAttacked: dodge && { cancelTarget: true },
        rescue: rescue && {
          amount: rescue.点数,
          selfOnly: rescue.范围 === "仅自己",
        },
      },
    };
    return [definition.name, rule] as const;
  }),
);

export function createDeck(): Card[] {
  return definitions
    .flatMap(({ name: kind, 牌面 }) => 牌面.map((face) => ({ kind, ...face })))
    .map((card, index) => ({ id: index + 1, ...card }));
}
