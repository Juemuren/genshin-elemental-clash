import * as z from "zod";
import { predicate } from "./conditions";
import { instruction } from "./effects";
import { input } from "./inputs";
import { queries } from "./query-schema";
import { name } from "./references";
import { responses } from "./responses";
import { validateProgram } from "./validation";

const program = z.strictObject({
  响应: responses.optional(),
  修正: queries.optional(),
  名称: name,
  描述: z.string(),
  类型: z.enum(["普通技", "限定技", "锁定技"]),
  时机: z.enum([
    "出牌阶段",
    "摸牌阶段",
    "进入开始阶段",
    "进入结束阶段",
    "其他角色进入开始阶段",
    "进入出牌阶段",
    "其他角色进入出牌阶段",
    "其他角色结束出牌阶段",
    "其他角色进入结束阶段",
    "附着元素后",
    "获得手牌后",
    "摸牌阶段外获得牌后",
    "进入濒死后",
    "回复生命点数后",
    "受到伤害后",
    "造成或受到伤害后",
    "扩散反应后",
    "格挡响应后",
    "攻击牌指定目标后",
    "对其他角色造成伤害后",
    "存活角色受到伤害后",
    "对其他存活角色造成伤害后",
    "指定或成为攻击牌目标后",
    "出牌阶段使用手牌后",
    "判定结果生效前",
    "攻击牌造成伤害后",
    "受到攻击牌伤害后",
    "任意角色受到伤害前",
    "受到伤害前",
    "受到其他角色伤害前",
    "受到有来源伤害前",
  ]),
  条件: predicate.optional(),
  限制: z
    .union([
      z.strictObject({ 每阶段: z.int().positive() }),
      z.strictObject({ 每回合: z.int().positive() }),
    ])
    .optional(),
  发动: z.array(z.strictObject({ name, input })),
  效果: instruction,
});
export type Program = z.infer<typeof program>;

export const programSchema = program.superRefine((p, ctx) => {
  if (p.响应?.some((r) => r.时机 === p.时机))
    ctx.addIssue({
      code: "custom",
      message: "同一时机不能同时声明发动与自动响应",
    });
  validateProgram(p, ctx);
});
