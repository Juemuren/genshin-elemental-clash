import { element } from "@gec/dsl/schemas/shared";
import * as z from "zod";
import type { PointName } from "../templates/points";
import type { StatusName } from "../templates/statuses";

const pair = z
  .tuple([element, element])
  .refine(([a, b]) => a !== b, "反应需要两种不同的元素");
const effectElement = z.union([
  element,
  z.literal("新附着元素"),
  z.literal("原附着元素"),
  z.strictObject({ 除去: element }),
]);
const reactionRange = z.literal("距离为一的所有角色");
const effect = z.union([
  z.strictObject({
    伤害: z.strictObject({ 元素: effectElement, 点数: z.int().positive() }),
    范围: reactionRange.optional(),
  }),
  z.strictObject({
    附着元素: effectElement,
    范围: reactionRange,
  }),
  z.strictObject({
    进入状态: z.custom<StatusName>(
      (v) => typeof v === "string" && v.endsWith("状态"),
    ),
    保留元素: effectElement.optional(),
  }),
  z.strictObject({
    获得积分: z.strictObject({
      名称: z.custom<PointName>(
        (v) => typeof v === "string" && v.endsWith("积分"),
      ),
      数量: z.int().positive(),
    }),
  }),
  z.strictObject({
    失去全部: z.array(z.enum(["手牌", "装备", "AP", "SP"])).min(1),
  }),
]);

export const reactionSchema = z.strictObject({
  名称: z.string().min(3).endsWith("反应"),
  描述: z.string().min(1),
  元素组合: z.array(pair).min(1),
  增伤: z.partialRecord(element, z.int().positive()).optional(),
  效果: effect,
});
export type ReactionTemplate = z.infer<typeof reactionSchema>;
export type ReactionElement = z.infer<typeof effectElement>;

export function 定义元素反应<const N extends string>(
  value: ReactionTemplate & { 名称: N },
) {
  return { ...reactionSchema.parse(value), 名称: value.名称 };
}
