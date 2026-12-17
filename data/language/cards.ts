import * as z from "zod";
import { 点数, 花色 } from "../domain";
import { cardSchema } from "../schemas/cards";

export const subtype = z.union([
  cardSchema.options[0].shape.子类型,
  cardSchema.options[1].shape.子类型,
  cardSchema.options[2].shape.子类型,
  cardSchema.options[3].shape.子类型,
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
