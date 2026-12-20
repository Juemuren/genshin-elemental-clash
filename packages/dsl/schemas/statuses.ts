import * as z from "zod";

import { element } from "./shared";

const damage = z.object({
  元素: element,
  点数: z.union([z.int().positive(), z.literal("同状态角色数")]),
});
export const statusSchema = z.strictObject({
  禁止: z.array(z.enum(["手牌", "技能", "防御", "伤害", "附着"])).optional(),
  受伤增加: z.int().positive().optional(),
  受伤解除阈值: z.int().positive().optional(),
  附着解除: z.union([z.literal("任意"), z.array(element)]).optional(),
  濒死解除: z.boolean().optional(),
  回合开始前解除: z.union([z.literal("跳过回合"), damage]).optional(),
  任意回合结束后解除: damage.optional(),
  回合外用牌后: damage.optional(),
  受到元素伤害后: z.literal("解除并传递给下一名同状态角色").optional(),
  进入救援时触发: z.boolean().optional(),
  名称: z.string().min(3).endsWith("状态"),
  描述: z.string().min(1),
});

export type StatusTemplate = z.infer<typeof statusSchema>;
