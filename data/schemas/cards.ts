import * as z from "zod";
import { 点数, 花色 } from "../domain";
import { action, named, skills, target } from "./shared";

const card = {
  ...named,
  图片: z.string().optional(),
  变体: z
    .array(z.strictObject({ 花色: z.enum(花色), 点数: z.enum(点数) }))
    .min(1),
};
const playable = {
  ...card,
  费用: z.union([z.int().nonnegative(), z.literal("x")]),
  打出: z.strictObject(action).optional(),
  使用: z.strictObject({ ...action, ...target }).optional(),
};
export const cardSchema = z.union([
  z.strictObject({
    ...playable,
    类型: z.literal("基本牌"),
    子类型: z.enum(["攻击牌", "防御牌", "恢复牌"]),
  }),
  z.strictObject({
    ...playable,
    类型: z.literal("锦囊牌"),
    子类型: z.enum(["即时锦囊牌", "延时锦囊牌"]),
  }),
  z.strictObject({
    ...card,
    ...skills,
    类型: z.literal("装备牌"),
    子类型: z.literal("武器牌"),
    攻击范围: z.int().positive(),
  }),
  z.strictObject({
    ...card,
    ...skills,
    类型: z.literal("装备牌"),
    子类型: z.enum(["防具牌", "翅膀牌", "宝物牌"]),
  }),
]);
export type CardTemplate = z.infer<typeof cardSchema>;
