import * as z from "zod";
import { element } from "./shared";

export type ReactionElement = z.infer<typeof effectElement>;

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

export function createReactionSchema<S extends string, P extends string>(
  statuses: Record<S, unknown>,
  points: Record<P, unknown>,
) {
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
      进入状态: z.custom<S>(
        (v) => typeof v === "string" && Object.hasOwn(statuses, v),
      ),
      保留元素: effectElement.optional(),
    }),
    z.strictObject({
      获得积分: z.strictObject({
        名称: z.custom<P>(
          (v) => typeof v === "string" && Object.hasOwn(points, v),
        ),
        数量: z.int().positive(),
      }),
    }),
    z.strictObject({
      失去全部: z.array(z.enum(["手牌", "装备", "AP", "SP"])).min(1),
    }),
  ]);

  return z.strictObject({
    名称: z.string().min(3).endsWith("反应"),
    描述: z.string().min(1),
    元素组合: z.array(pair).min(1),
    增伤: z.partialRecord(element, z.int().positive()).optional(),
    效果: effect,
  });
}

export type ReactionTemplate<S extends string, P extends string> = z.infer<
  ReturnType<typeof createReactionSchema<S, P>>
>;

export function createReactionDefinition<S extends string, P extends string>(
  statuses: Record<S, unknown>,
  points: Record<P, unknown>,
) {
  const schema = createReactionSchema(statuses, points);
  return function 定义元素反应<const N extends string>(
    value: ReactionTemplate<S, P> & { 名称: N },
  ) {
    return { ...schema.parse(value), 名称: value.名称 };
  };
}
