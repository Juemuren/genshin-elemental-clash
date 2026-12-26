import * as z from "zod";

const name = z.string().trim().min(1);
export const variable = z.strictObject({ kind: z.literal("variable"), name });
export const numberNode = z.discriminatedUnion("kind", [
  z.strictObject({ kind: z.literal("literal"), value: z.int().nonnegative() }),
  variable,
  z.strictObject({ kind: z.literal("living") }),
  z.strictObject({ kind: z.literal("phaseAP") }),
  z.strictObject({
    kind: z.literal("zoneCount"),
    owner: z.enum(["自己", "阶段角色"]),
    pile: name.optional(),
  }),
  z.strictObject({ kind: z.literal("lostHp") }),
  z.strictObject({ kind: z.literal("length"), cards: variable }),
  z.strictObject({ kind: z.enum(["hp", "ap", "available", "playDamage"]) }),
  z.strictObject({
    kind: z.enum(["subtract", "add", "multiply", "minimum", "floorDivide"]),
    get left() {
      return numberNode;
    },
    get right() {
      return numberNode;
    },
  }),
]);
export type Numeric = z.infer<typeof numberNode>;
export const condition = z.strictObject({
  kind: z.enum(["equal", "atLeast"]),
  left: numberNode,
  right: numberNode,
});
