import * as z from "zod";
import { variable } from "./numeric";

export const equipmentSubtype = z.enum([
  "武器牌",
  "防具牌",
  "翅膀牌",
  "宝物牌",
]);
export type EquipmentSubtype = z.infer<typeof equipmentSubtype>;
export const name = z.string().trim().min(1);

export const actor = z.union([
  variable,
  z.strictObject({ kind: z.enum(["self", "source"]) }),
]);
export type Actor = z.infer<typeof actor>;
