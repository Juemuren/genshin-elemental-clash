import * as z from "zod";
import { programSchema, responses } from "../language/ast";
import { cardRequirement } from "../language/cards";
import { queries } from "../language/query";
import { named } from "./shared";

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

export const 持续技能 = z
  .strictObject({
    ...named,
    描述: z.string(),
    类型: z.enum(["普通技", "锁定技"]),
    响应: responses.optional(),
    修正: queries.optional(),
    当作手牌: z.array(cardConversion).min(1).optional(),
  })
  .refine(
    (skill) => !skill.响应 || skill.类型 === "锁定技",
    "自动响应要求锁定技",
  )
  .refine((skill) => !!skill.响应 || !!skill.修正 || !!skill.当作手牌?.length);

export const skillSchema = z.union([持续技能, programSchema]);
export type SkillTemplate = z.infer<typeof skillSchema>;

export type 行动技能模板 = z.infer<typeof programSchema>;
export type 持续技能模板 = z.infer<typeof 持续技能>;
