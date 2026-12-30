import * as z from "zod";
import { 花色 } from "../domain";
import { numberNode } from "./numeric";

import { actor, equipmentSubtype, name } from "./references";

export const input = z.discriminatedUnion("kind", [
  z.strictObject({
    kind: z.literal("cards"),
    range: z.union([
      z.strictObject({ owner: actor, pile: name }),
      z.strictObject({ zones: z.array(z.enum(["手牌区", "装备区"])).min(1) }),
    ]),
    minimum: z.int().nonnegative(),
    maximum: numberNode.optional(),
    exact: z.literal(true).optional(),
    all: z.literal(true).optional(),
    同组: z.literal("花色").optional(),
    discard: z.literal(true).optional(),
  }),
  z.strictObject({
    kind: z.literal("pay"),
    cost: z.union([z.int().positive(), z.literal("全部")]),
  }),
  z.strictObject({
    kind: z.literal("spend"),
    minimum: z.int().positive(),
    maximum: numberNode,
  }),
  z.strictObject({
    kind: z.literal("characters"),
    pool: z.enum(["others", "living", "attackRange"]),
    distance: z.literal(1).optional(),
    minimum: z.int().positive(),
    maximum: z.union([z.int().positive(), z.literal("paid")]),
  }),
  z.strictObject({
    kind: z.literal("alternative"),
    cost: z.int().positive(),
    子类型: equipmentSubtype,
  }),
  z.strictObject({
    kind: z.literal("character"),
    pool: z.enum(["others", "living", "attackRange"]),
    自己手牌至少: z.int().positive().optional(),
    目标手牌至少: z.int().positive().optional(),
  }),
  z.strictObject({
    kind: z.literal("paidCard"),
    zones: z.array(z.enum(["手牌区", "装备区"])).min(1),
    子类型: equipmentSubtype.optional(),
    与自己放置的牌同花色: name.optional(),
    花色: z.enum(花色).optional(),
    本回合不同类型: z.literal(true).optional(),
  }),
  z.strictObject({
    kind: z.literal("card"),
    zones: z.array(z.enum(["手牌区", "装备区"])).min(1),
    suit: z.enum(花色).optional(),
  }),
]);
export type Input = z.infer<typeof input>;
export const lane = z.discriminatedUnion("kind", [
  z.strictObject({ kind: z.literal("hand"), owner: actor, count: numberNode }),
  z.strictObject({
    kind: z.enum(["top", "bottom"]),
    count: numberNode,
    order: z.literal("chosen"),
  }),
]);
export type Lane = z.infer<typeof lane>;
