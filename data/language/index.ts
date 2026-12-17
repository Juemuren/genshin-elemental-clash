import type { 花色 } from "../domain";
import {
  type Input,
  type Instruction,
  type Lane,
  type Numeric,
  type Program,
  programSchema,
} from "./ast";

// 构建器只在定义阶段运行。每次定义独享符号表，AST 只保存局部名。
type Scope = ReadonlyMap<symbol, string>;
type Build<T> = (scope: Scope) => T;
type Step = Build<Instruction>;
type Amount = number | 数值;

function reference(key: symbol, scope: Scope) {
  const name = scope.get(key);
  if (!name) throw new Error("引用超出本技能的绑定作用域");
  return { kind: "variable", name } as const;
}

function numberOf(n: Amount, scope: Scope): Numeric {
  return typeof n === "number" ? { kind: "literal", value: n } : n.build(scope);
}
class 数值 {
  constructor(readonly build: Build<Numeric>) {}
  private combine(
    kind: "multiply" | "add" | "minimum" | "floorDivide",
    value: Amount,
  ): 数值 {
    return new 数值((scope) => ({
      kind,
      left: this.build(scope),
      right: numberOf(value, scope),
    }));
  }
  乘以(value: Amount) {
    return this.combine("multiply", value);
  }
  加上(value: Amount) {
    return this.combine("add", value);
  }
  整除(value: number) {
    return this.combine("floorDivide", value);
  }
  取小(value: Amount) {
    return this.combine("minimum", value);
  }
  至少(value: Amount): Build<Extract<Instruction, { kind: "if" }>["test"]> {
    return (scope) => ({
      kind: "atLeast",
      left: this.build(scope),
      right: numberOf(value, scope),
    });
  }
}
class 角色 {
  readonly kind = "角色";
  constructor(
    readonly build: Build<{ kind: "self" } | ReturnType<typeof reference>>,
  ) {}
}
class 单牌 {
  readonly kind = "单牌";
  constructor(readonly build: Build<ReturnType<typeof reference>>) {}
}

export const 自己 = new 角色(() => ({ kind: "self" }));
export const 自己的 = {
  出牌阶段: "出牌阶段",
  摸牌阶段: "摸牌阶段",
  行动点: new 数值(() => ({ kind: "ap" })),
  手牌或装备: {
    花色为: (suit: (typeof 花色)[number]) => ({
      suit,
      zones: ["手牌区", "装备区"] as const,
    }),
  },
} as const;
export const 可摸牌数 = new 数值(() => ({ kind: "available" }));
export const 取较小值 = (a: 数值, b: Amount) => a.取小(b);
export const 每阶段 = (每阶段: number) => ({ 每阶段 });
export const 其它角色 = "others";
export const 存活角色 = "living";

type Binding = 数值 | 角色 | 单牌;
interface Declaration<T extends Binding> {
  input: Input;
  bind: (key: symbol) => T;
}
export function 行动点(cost: number): Declaration<数值> {
  return {
    input: { kind: "pay", cost },
    bind: (key) => new 数值((s) => reference(key, s)),
  };
}
export function 消耗行动点({
  最少,
  最多,
}: {
  最少: number;
  最多: Amount;
}): Declaration<数值> {
  return {
    input: { kind: "spend", minimum: 最少, maximum: numberOf(最多, new Map()) },
    bind: (key) => new 数值((s) => reference(key, s)),
  };
}
export function 选择角色(
  pool: "others" | "living",
  count: 1,
): Declaration<角色> {
  if (count !== 1) throw new Error("需要单个角色");
  return {
    input: { kind: "character", pool },
    bind: (key) => new 角色((s) => reference(key, s)),
  };
}
export function 选择牌(
  filter: ReturnType<typeof 自己的.手牌或装备.花色为>,
  count: 1,
): Declaration<单牌> {
  if (count !== 1) throw new Error("需要单张牌");
  return {
    input: { kind: "card", suit: filter.suit, zones: [...filter.zones] },
    bind: (key) => new 单牌((s) => reference(key, s)),
  };
}
type Declarations = Record<string, Declaration<Binding>>;
type Bound<D extends Declarations> = {
  [K in keyof D]: ReturnType<D[K]["bind"]>;
};
export function 可选<D extends Declarations>(fields: D) {
  return { fields };
}
export function 定义技能<D extends Declarations>(
  definition: Omit<Program, "发动" | "效果"> & {
    发动: { fields: D };
    效果: (bindings: Bound<D>) => Step;
  },
): Program {
  const { 发动, 效果, ...metadata } = definition;
  const scope = new Map<symbol, string>();
  const inputs: Program["发动"] = [];
  const bindings = Object.fromEntries(
    Object.entries(发动.fields).map(([name, field]) => {
      const key = Symbol(name);
      scope.set(key, name);
      inputs.push({ name, input: field.input });
      return [name, field.bind(key)];
    }),
  ) as Bound<D>;
  return programSchema.parse({
    ...metadata,
    发动: inputs,
    效果: 效果(bindings)(scope),
  });
}

export function 顺序(first: Step, ...rest: Step[]): Step {
  return (scope) => ({
    kind: "sequence",
    steps: [first, ...rest].map((step) => step(scope)),
  });
}
export function 如果(
  test: ReturnType<数值["至少"]>,
  yes: Step,
  no?: Step,
): Step {
  return (scope) => ({
    kind: "if",
    test: test(scope),
    consequent: yes(scope),
    ...(no ? { otherwise: no(scope) } : {}),
  });
}
export function 摸牌(count: Amount, target = 自己): Step {
  return (scope) => ({
    kind: "draw",
    target: target.build(scope),
    count: numberOf(count, scope),
  });
}
export function 回复生命(count: Amount, target = 自己): Step {
  return (scope) => ({
    kind: "heal",
    target: target.build(scope),
    count: numberOf(count, scope),
  });
}
export function 将(card: 单牌) {
  const facing = (face: "正面" | "背面") => ({
    置于角色牌上: (target: 角色) => ({
      称为:
        (pile: string): Step =>
        (scope) => ({
          kind: "move",
          card: card.build(scope),
          target: target.build(scope),
          pile,
          face,
        }),
    }),
  });
  return { 正面朝上: () => facing("正面"), 背面朝上: () => facing("背面") };
}
export const 牌堆顶 = (count: Amount) => ({ count, source: "top" as const });
export function 获取(count: Amount, owner = 自己): Build<Lane> {
  return (scope) => ({
    kind: "hand",
    owner: owner.build(scope),
    count: numberOf(count, scope),
  });
}
export const 任意顺序 = "chosen";
export function 置于牌堆底(count: Amount, order: typeof 任意顺序): Build<Lane> {
  return (scope) => ({ kind: "bottom", order, count: numberOf(count, scope) });
}
export function 观看({ count, source }: ReturnType<typeof 牌堆顶>) {
  return {
    分配为:
      (first: Build<Lane>, ...rest: Build<Lane>[]): Step =>
      (scope) => ({
        kind: "distribute",
        source,
        count: numberOf(count, scope),
        lanes: [first, ...rest].map((lane) => lane(scope)),
      }),
  };
}
export function 跳过摸牌阶段(): Step {
  return () => ({ kind: "skip", phase: "摸牌阶段" });
}
