import * as z from "zod";
import type {
  Activation,
  ActivationResult,
  Context,
  EffectContext,
} from "../dsl";
import { action, callback, named, target } from "./shared";

export const skillSchema = z.strictObject({
  ...named,
  ...action,
  ...target,
  类型: z.enum(["普通技", "锁定技", "限定技"]),
  发动: callback<(context: Context) => Activation>(),
  效果: callback<
    (
      context: EffectContext,
      activation: ActivationResult,
    ) => void | Promise<void>
  >(),
  禁止用牌: z.boolean().optional(),
  禁止装备: z.boolean().optional(),
  禁止成为目标: callback<(card: string) => boolean>().optional(),
  费用修正: callback<(hp: number, attack: boolean) => number>().optional(),
  距离修正: callback<(context: Context, target: string) => number>().optional(),
  攻击范围修正: callback<(hp: number) => number>().optional(),
  附加目标距离: callback<(subtype: string) => number | undefined>().optional(),
});
export type SkillTemplate = z.infer<typeof skillSchema>;
