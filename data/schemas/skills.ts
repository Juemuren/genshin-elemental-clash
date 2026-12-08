import * as z from "zod";
import type {
  Activation,
  ActivationResult,
  Context,
  EffectContext,
} from "../dsl";
import { action, callback, named, target } from "./shared";

const 行动技能 = z.strictObject({
  ...named,
  ...action,
  ...target,
  类型: z.enum(["普通技", "限定技"]),
  发动: callback<(context: Context) => Activation>(),
  效果: callback<
    (
      context: EffectContext,
      activation: ActivationResult,
    ) => void | Promise<void>
  >(),
});

const 持续技能 = z.strictObject({
  ...named,
  描述: action.描述,
  类型: z.enum(["普通技", "锁定技"]),
  触发: z.never().optional(),
  目标: z.never().optional(),
  发动: z.never().optional(),
  效果: callback<(context: EffectContext) => void | Promise<void>>(),
});

export const skillSchema = z.union([行动技能, 持续技能]);
export type SkillTemplate = z.infer<typeof skillSchema>;

export type 行动技能模板 = z.infer<typeof 行动技能>;
export type 持续技能模板 = z.infer<typeof 持续技能>;
