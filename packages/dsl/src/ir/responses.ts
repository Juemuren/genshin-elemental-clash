import * as z from "zod";
import { 元素 } from "../domain";
import { instruction } from "./effects";

import { name } from "./references";
import { validateProgram } from "./validation";

const responseTiming = z.union([
  z.strictObject({ 事件: z.literal("失去积分"), 名称: name, 曾发动: name }),
  z.enum([
    "攻击牌指定目标后",
    "使用攻击牌后",
    "任意角色进入开始阶段",
    "任意角色指定攻击目标后",
    "其他角色使用手牌后",
  ]),
  z.strictObject({
    事件: z.literal("牌移动后"),
    名称: name,
    范围: z.enum(["自己", "自己放置"]),
    同花色时取: z.enum(["首对", "全部"]),
  }),
  z.enum([
    "进入开始阶段",
    "装备后",
    "失去装备",
    "其他角色进入结束阶段",
    "受到有来源伤害前",
  ]),
  z.strictObject({
    事件: z.enum(["伤害结算前", "附着元素前"]),
    元素: z.enum(元素),
  }),
]);
export const responses = z
  .array(
    z.strictObject({
      时机: responseTiming,
      本回合已发动: z.literal(true).optional(),
      来源在攻击范围内: z.literal(true).optional(),
      有牌: z
        .strictObject({
          持有者: z.enum(["自己", "阶段角色", "伤害来源", "事件角色"]),
          同类型: z.literal(true).optional(),
          距离一的其他角色: z.literal(true).optional(),
          名称: name,
          自己放置: z.literal(true).optional(),
        })
        .optional(),
      效果: instruction,
    }),
  )
  .min(1)
  .superRefine((entries, ctx) => {
    const seen = new Set<string>();
    for (const [index, entry] of entries.entries()) {
      const key = JSON.stringify(entry.时机);
      if (seen.has(key))
        ctx.addIssue({ code: "custom", message: "重复的自动响应时机" });
      seen.add(key);
      if (entry.来源在攻击范围内 && entry.时机 !== "受到有来源伤害前")
        ctx.addIssue({ code: "custom", message: "当前时机没有伤害来源" });
      if (
        (entry.有牌?.持有者 === "阶段角色" &&
          entry.时机 !== "其他角色进入结束阶段") ||
        (entry.有牌?.持有者 === "伤害来源" && entry.时机 !== "受到有来源伤害前")
      )
        ctx.addIssue({ code: "custom", message: "当前响应无法确定牌的持有者" });
      if (
        typeof entry.时机 === "object" &&
        entry.时机.事件 === "牌移动后" &&
        entry.有牌
      )
        ctx.addIssue({ code: "custom", message: "移牌响应已绑定区域牌" });
      if (
        entry.有牌?.持有者 === "事件角色" &&
        ![
          "任意角色进入开始阶段",
          "任意角色指定攻击目标后",
          "其他角色使用手牌后",
          "其他角色进入结束阶段",
        ].includes(String(entry.时机))
      )
        ctx.addIssue({ code: "custom", message: "缺少事件角色" });
      if (entry.有牌?.同类型 && entry.时机 !== "其他角色使用手牌后")
        ctx.addIssue({ code: "custom", message: "缺少使用的手牌" });
      if (entry.有牌?.距离一的其他角色 && entry.有牌.持有者 !== "事件角色")
        ctx.addIssue({ code: "custom", message: "缺少距离起点" });
      validateProgram(entry, ctx, [index]);
    }
  });
export type AutomaticResponse = z.infer<typeof responses>[number];
