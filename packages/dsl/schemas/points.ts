import * as z from "zod";

export const pointSchema = z.strictObject({
  技能类型: z.literal("限定技").optional(),
  结束阶段: z
    .object({ 消耗: z.int().positive(), 流失生命点数: z.int().positive() })
    .optional(),
  出牌阶段: z
    .object({
      消耗: z.int().positive(),
      增加: z.enum(["HP", "AP"]),
      点数: z.int().positive(),
    })
    .optional(),
  名称: z.string().min(3).endsWith("积分"),
  描述: z.string().min(1),
});

export type PointTemplate = z.infer<typeof pointSchema>;
