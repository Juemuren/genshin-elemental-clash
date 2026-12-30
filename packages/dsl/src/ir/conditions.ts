import * as z from "zod";
import { condition } from "./numeric";

import { equipmentSubtype, name } from "./references";

export const noAura = z.strictObject({ kind: z.literal("noAura") });
export const predicate = z.discriminatedUnion("kind", [
  condition,
  noAura,
  z.strictObject({ kind: z.literal("movedCount"), count: z.int().positive() }),
  z.strictObject({
    kind: z.literal("equipped"),
    subtype: equipmentSubtype.optional(),
  }),
  z.strictObject({
    kind: z.literal("all"),
    get terms() {
      return z.array(predicate).min(1);
    },
  }),
  z.strictObject({ kind: z.literal("cardName"), name }),
  z.strictObject({
    kind: z.literal("exists"),
    ref: z.literal("previous"),
    get body() {
      return predicate;
    },
  }),
  z.strictObject({
    kind: z.literal("any"),
    get terms() {
      return z.array(predicate).min(1);
    },
  }),
  z.strictObject({
    kind: z.literal("same"),
    field: z.enum(["花色", "点数"]),
    left: z.enum(["current", "previous"]),
    right: z.enum(["current", "previous"]),
  }),
]);
export type Predicate = z.infer<typeof predicate>;
