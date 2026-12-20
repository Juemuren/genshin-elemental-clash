import * as z from "zod";
import { 点数, 花色 } from "../domain";
export const subtype = z.union([
  z.enum(["攻击牌", "防御牌", "恢复牌"]),
  z.enum(["即时锦囊牌", "延时锦囊牌"]),
  z.literal("武器牌"),
  z.enum(["防具牌", "翅膀牌", "宝物牌"]),
]);
const predicate = z.union([
  z.strictObject({ 名称: z.string().min(1) }),
  z.strictObject({ 子类型: subtype }),
  z.strictObject({ 花色: z.enum(花色) }),
  z.strictObject({ 花色属于: z.array(z.enum(花色)).readonly() }),
  z.strictObject({ 点数: z.enum(点数) }),
  z.strictObject({ 放置者: z.string().min(1) }),
  z.strictObject({
    类型不属于: z
      .array(z.enum(["基本牌", "锦囊牌", "装备牌"]).nullable())
      .readonly(),
  }),
]);
export const cardRequirement = z.strictObject({
  每张: predicate.optional(),
  同组: z.enum(["颜色", "花色"]).optional(),
});
export type CardRequirement = z.infer<typeof cardRequirement>;
