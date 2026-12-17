import * as z from "zod";
import type {
  Activation,
  ActivationResult,
  Context,
  EffectContext,
  EventEffects,
} from "../dsl";
import { programSchema, responses } from "../language/ast";
import { cardRequirement } from "../language/cards";
import { queries } from "../language/query";
import { action, callback, named } from "./shared";

const eventEffects = z.custom<EventEffects>(
  (value) =>
    !!value &&
    typeof value === "object" &&
    !Array.isArray(value) &&
    Object.values(value).every(
      (handler) =>
        typeof handler === "function" ||
        (handler &&
          typeof handler === "object" &&
          (handler.范围 === "全场" || handler.自动 === true) &&
          typeof handler.执行 === "function"),
    ),
);

const cardConversion = z.strictObject({
  方式: z.enum(["使用", "打出"]),
  当作: z.string().min(1),
  数量: z.int().positive(),
  区域列表: z
    .array(z.enum(["手牌区", "装备区"]))
    .min(1)
    .readonly()
    .optional(),
  要求: cardRequirement.optional(),
});

const 行动技能 = z.strictObject({
  ...named,
  ...action,
  类型: z.enum(["普通技", "限定技"]),
  发动: callback<(context: Context) => Activation>().optional(),
  效果: z.union([
    callback<
      (
        context: EffectContext,
        activation: ActivationResult,
      ) => void | Promise<void>
    >(),
    eventEffects,
  ]),
});

const 持续技能 = z
  .strictObject({
    ...named,
    描述: action.描述,
    类型: z.enum(["普通技", "锁定技"]),
    触发: z.never().optional(),
    发动: z.never().optional(),
    响应: responses.optional(),
    修正: queries.optional(),
    当作手牌: z.array(cardConversion).min(1).optional(),
    效果: z
      .union([
        callback<(context: EffectContext) => void | Promise<void>>(),
        eventEffects,
      ])
      .optional(),
  })
  .refine(
    (skill) => !skill.响应 || (skill.类型 === "锁定技" && !skill.效果),
    "自动响应要求无效果回调的锁定技",
  )
  .refine(
    (skill) =>
      !!skill.响应 || !!skill.修正 || !!skill.效果 || !!skill.当作手牌?.length,
  );

export const skillSchema = z.union([行动技能, 持续技能, programSchema]);
export type SkillTemplate = z.infer<typeof skillSchema>;

export type 行动技能模板 = z.infer<typeof 行动技能>;
export type 持续技能模板 = z.infer<typeof 持续技能>;
