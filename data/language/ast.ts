import * as z from "zod";
import { 花色 } from "../domain";

const name = z.string().trim().min(1);
const variable = z.strictObject({ kind: z.literal("variable"), name });
const numberNode = z.discriminatedUnion("kind", [
  z.strictObject({ kind: z.literal("literal"), value: z.int().nonnegative() }),
  variable,
  z.strictObject({ kind: z.enum(["ap", "available"]) }),
  z.strictObject({
    kind: z.enum(["add", "multiply", "minimum", "floorDivide"]),
    get left() {
      return numberNode;
    },
    get right() {
      return numberNode;
    },
  }),
]);
export type Numeric = z.infer<typeof numberNode>;
const actor = z.union([variable, z.strictObject({ kind: z.literal("self") })]);
const condition = z.strictObject({
  kind: z.enum(["equal", "atLeast"]),
  left: numberNode,
  right: numberNode,
});
const input = z.discriminatedUnion("kind", [
  z.strictObject({ kind: z.literal("pay"), cost: z.int().positive() }),
  z.strictObject({
    kind: z.literal("spend"),
    minimum: z.int().positive(),
    maximum: numberNode,
  }),
  z.strictObject({
    kind: z.literal("character"),
    pool: z.enum(["others", "living"]),
  }),
  z.strictObject({
    kind: z.literal("card"),
    zones: z.array(z.enum(["手牌区", "装备区"])).min(1),
    suit: z.enum(花色),
  }),
]);
export type Input = z.infer<typeof input>;
const lane = z.discriminatedUnion("kind", [
  z.strictObject({ kind: z.literal("hand"), owner: actor, count: numberNode }),
  z.strictObject({
    kind: z.enum(["top", "bottom"]),
    count: numberNode,
    order: z.literal("chosen"),
  }),
]);
export type Lane = z.infer<typeof lane>;
const instruction = z.discriminatedUnion("kind", [
  z.strictObject({
    kind: z.enum(["draw", "heal"]),
    target: actor,
    count: numberNode,
  }),
  z.strictObject({
    kind: z.literal("move"),
    card: variable,
    target: actor,
    pile: name,
    face: z.enum(["正面", "背面"]),
  }),
  z.strictObject({
    kind: z.literal("distribute"),
    source: z.literal("top"),
    count: numberNode,
    lanes: z.array(lane).min(1),
  }),
  z.strictObject({
    kind: z.literal("skip"),
    phase: z.enum(["摸牌阶段", "出牌阶段"]),
  }),
  z.strictObject({
    kind: z.literal("sequence"),
    get steps() {
      return z.array(instruction).min(1);
    },
  }),
  z.strictObject({
    kind: z.literal("if"),
    test: condition,
    get consequent() {
      return instruction;
    },
    get otherwise() {
      return instruction.optional();
    },
  }),
]);
export type Instruction = z.infer<typeof instruction>;
const program = z.strictObject({
  名称: name,
  描述: z.string(),
  类型: z.literal("普通技"),
  时机: z.enum(["出牌阶段", "摸牌阶段"]),
  限制: z.strictObject({ 每阶段: z.int().positive() }).optional(),
  发动: z.array(z.strictObject({ name, input })),
  效果: instruction,
});
export type Program = z.infer<typeof program>;

export const programSchema = program.superRefine((p, ctx) => {
  const fail = (message: string) => ctx.addIssue({ code: "custom", message });
  const symbols = new Map<string, Input["kind"]>();
  const used = new Set<string>();
  function requireSymbol(id: string, type: "character" | "card" | "number") {
    const binding = symbols.get(id);
    if (
      type === "number"
        ? binding !== "pay" && binding !== "spend"
        : binding !== type
    )
      fail(`绑定 ${id} 不属于 ${type}`);
  }
  function numeric(n: Numeric): void {
    switch (n.kind) {
      case "literal":
      case "ap":
      case "available":
        return;
      case "variable":
        requireSymbol(n.name, "number");
        return;
      case "floorDivide":
      case "minimum":
      case "add":
      case "multiply":
        if (
          n.kind === "floorDivide" &&
          (n.right.kind !== "literal" || !n.right.value)
        )
          fail("整除的除数必须为正整数常量");
        numeric(n.left);
        numeric(n.right);
        return;
      default:
        n satisfies never;
    }
  }
  for (const { input } of p.发动)
    if (input.kind === "spend") numeric(input.maximum);
  for (const { name, input } of p.发动) {
    if (symbols.has(name)) fail(`重复绑定：${name}`);
    const slot = input.kind === "spend" ? "pay" : input.kind;
    if (used.has(slot)) fail(`当前发动协议仅支持一个同类输入：${slot}`);
    used.add(slot);
    symbols.set(name, input.kind);
  }
  function role(ref: z.infer<typeof actor>) {
    if (ref.kind === "variable") requireSymbol(ref.name, "character");
  }
  function check(step: Instruction): void {
    switch (step.kind) {
      case "sequence":
        step.steps.forEach(check);
        return;
      case "if":
        numeric(step.test.left);
        numeric(step.test.right);
        check(step.consequent);
        if (step.otherwise) check(step.otherwise);
        return;
      case "skip":
        if (p.时机 !== step.phase) fail("只能跳过当前阶段");
        return;
      case "draw":
      case "heal":
        role(step.target);
        numeric(step.count);
        return;
      case "move":
        requireSymbol(step.card.name, "card");
        role(step.target);
        return;
      case "distribute":
        numeric(step.count);
        for (const lane of step.lanes) {
          numeric(lane.count);
          if (lane.kind === "hand") role(lane.owner);
        }
        return;
      default:
        step satisfies never;
    }
  }
  check(p.效果);
});
