import * as z from "zod";
import { element, named, skills } from "./shared";

export const characterSchema = z.strictObject({
  ...named,
  图片: z.string().optional(),
  ...skills,
  势力: z.enum(["原神", "魔神"]),
  子势力: z.string().min(1),
  生命点数上限: z.int().nonnegative(),
  行动点数上限: z.int().nonnegative(),
  神之眼属性: z.union([element, z.tuple([element], element)]),
});
export type CharacterTemplate = z.infer<typeof characterSchema>;
