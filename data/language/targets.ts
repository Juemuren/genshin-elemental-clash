import * as z from "zod";

export const cardTiming = z.union([
  z.literal("自己的出牌阶段"),
  z.literal("成为锦囊牌目标后"),
  z.strictObject({
    自己: z
      .array(
        z.enum([
          "请求打出手牌",
          "成为攻击牌目标后",
          "受到有来源伤害后",
          "附着元素后",
        ]),
      )
      .min(1),
  }),
  z.strictObject({
    进入状态: z.string().min(1),
    角色: z.enum(["自己", "任意角色"]),
  }),
]);
export type CardTiming = z.infer<typeof cardTiming>;

export const targetSelection = z.strictObject({
  范围: z.enum(["自己", "存活角色", "其它角色", "伤害来源", "锦囊目标"]),
  距离: z
    .union([z.literal(1), z.literal("攻击范围内"), z.literal("自己或距离为一")])
    .optional(),
  自己手牌至少: z.int().positive().optional(),
  目标手牌至少: z.int().positive().optional(),
  数量: z.union([z.literal(1), z.literal("全部"), z.literal("至少一名")]),
});
export type TargetSelection = z.infer<typeof targetSelection>;
