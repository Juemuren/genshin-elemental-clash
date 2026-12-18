import * as z from "zod";
import { 点数, 花色 } from "../domain";
import { cardStep, validateSteps } from "../language/card-effects";
import { subtype } from "../language/cards";
import { cardTiming, targetSelection } from "../language/targets";
import { action, named, skills } from "./shared";

const cardAction = {
  描述: action.描述,
  触发: cardTiming,
  效果: z.array(cardStep),
};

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
  打出: z
    .strictObject(cardAction)
    .superRefine(({ 触发, 效果 }, ctx) => {
      validateSteps(效果, 触发, false, ctx);
    })
    .optional(),
  使用: z
    .strictObject({ ...cardAction, 目标: targetSelection })
    .superRefine(({ 触发, 目标 }, ctx) => {
      if (
        目标.范围 === "伤害来源" &&
        !(
          typeof 触发 === "object" &&
          "自己" in 触发 &&
          触发.自己.every((kind) => kind === "受到有来源伤害后")
        )
      )
        ctx.addIssue({ code: "custom", message: "当前触发无法读取伤害来源" });
      if (目标.范围 === "锦囊目标" && 触发 !== "成为锦囊牌目标后")
        ctx.addIssue({ code: "custom", message: "当前触发无法读取锦囊目标" });
    })
    .optional(),
};
export const cardSchema = z
  .union([
    z.strictObject({
      ...playable,
      类型: z.literal("基本牌"),
      子类型: subtype.options[0],
    }),
    z.strictObject({
      ...playable,
      类型: z.literal("锦囊牌"),
      子类型: subtype.options[1],
    }),
    z.strictObject({
      ...card,
      ...skills,
      类型: z.literal("装备牌"),
      子类型: subtype.options[2],
      攻击范围: z.int().positive(),
    }),
    z.strictObject({
      ...card,
      ...skills,
      类型: z.literal("装备牌"),
      子类型: subtype.options[3],
    }),
  ])
  .superRefine((card, ctx) => {
    if ("使用" in card && card.使用)
      validateSteps(
        card.使用.效果,
        card.使用.触发,
        true,
        ctx,
        card.子类型 === "延时锦囊牌",
      );
  });
export type CardTemplate = z.infer<typeof cardSchema>;
