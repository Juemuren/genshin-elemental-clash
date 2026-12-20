import type { ElementName, 花色 } from "../domain";
import {
  type AutomaticResponse,
  type EquipmentSubtype,
  type Input,
  type Instruction,
  type Lane,
  type Numeric,
  type Predicate,
  type Program,
  programSchema,
} from "./ast";
import { simpleCardStep } from "./card-effects";

export { 判定牌, 当前卡牌 } from "./card-effects";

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

export function numberOf(n: Amount, scope: Scope): Numeric {
  return typeof n === "number" ? { kind: "literal", value: n } : n.build(scope);
}
export class 数值 {
  constructor(readonly build: Build<Numeric>) {}
  private combine(
    kind: "subtract" | "multiply" | "add" | "minimum" | "floorDivide",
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
  减去(value: Amount) {
    return this.combine("subtract", value);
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
  等于(
    value: Amount,
  ): Build<Extract<Predicate, { kind: "equal" | "atLeast" }>> {
    return (scope) => ({
      kind: "equal",
      left: this.build(scope),
      right: numberOf(value, scope),
    });
  }
  至多(
    value: Amount,
  ): Build<Extract<Predicate, { kind: "equal" | "atLeast" }>> {
    return (scope) => ({
      kind: "atLeast",
      left: numberOf(value, scope),
      right: this.build(scope),
    });
  }
  至少(
    value: Amount,
  ): Build<Extract<Predicate, { kind: "equal" | "atLeast" }>> {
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
    readonly build: Build<
      { kind: "self" | "source" } | ReturnType<typeof reference>
    >,
  ) {}
}
class 单牌 {
  readonly kind = "单牌";
  constructor(readonly build: Build<ReturnType<typeof reference>>) {}
}

class 牌集合 {
  readonly kind = "牌集合";
  constructor(readonly build: Build<ReturnType<typeof reference>>) {}
  get 张数() {
    return new 数值((s) => ({ kind: "length", cards: this.build(s) }));
  }
}

class 牌面 {
  constructor(
    private readonly field: "current" | "previous",
    private readonly key: symbol,
  ) {}
  private read(scope: Scope) {
    if (!scope.has(this.key)) throw new Error("牌面引用超出作用域");
    return this.field;
  }
  private same(field: "花色" | "点数", other: 牌面): Build<Predicate> {
    return (s) => ({
      kind: "same",
      field,
      left: this.read(s),
      right: other.read(s),
    });
  }
  花色相同(other: 牌面) {
    return this.same("花色", other);
  }
  点数相同(other: 牌面) {
    return this.same("点数", other);
  }
}
export function 或(
  first: Build<Predicate>,
  ...rest: Build<Predicate>[]
): Build<Predicate> {
  return (scope) => ({
    kind: "any",
    terms: [first, ...rest].map((test) => test(scope)),
  });
}
function cardEvent(current: symbol) {
  return {
    使用的牌: new 牌面("current", current),
    上一张牌: {
      存在且(body: (previous: 牌面) => Build<Predicate>): Build<Predicate> {
        const key = Symbol("上一张牌");
        const test = body(new 牌面("previous", key));
        return (scope) => ({
          kind: "exists",
          ref: "previous",
          body: test(new Map(scope).set(key, "previous")),
        });
      },
    },
  };
}
export const 使用牌名为 =
  (name: string): Build<Predicate> =>
  () => ({ kind: "cardName", name });
export const 伤害来源 = new 角色(() => ({ kind: "source" }));
export const 自己 = new 角色(() => ({ kind: "self" }));
export const 未附着元素 = () => ({ kind: "noAura" }) as const;
export function 且(
  first: Build<Predicate>,
  second: Build<Predicate>,
  ...rest: Build<Predicate>[]
): Build<Predicate> {
  return (s) => ({
    kind: "all",
    terms: [first, second, ...rest].map((f) => f(s)),
  });
}
function 张数(owner: "自己" | "阶段角色", pile?: string) {
  return new 数值(() => ({
    kind: "zoneCount",
    owner,
    ...(pile ? { pile } : {}),
  }));
}
export const 阶段角色的 = {
  行动点: new 数值(() => ({ kind: "phaseAP" })),
  角色牌上: (pile: string) => ({ pile, owner: "阶段角色" as const }),
  手牌数: 张数("阶段角色"),
  角色牌上张数: (名称: string) => 张数("阶段角色", 名称),
};
export const 自己的 = {
  手牌数: 张数("自己"),
  角色牌上张数: (名称: string) => 张数("自己", 名称),
  已损失生命: new 数值(() => ({ kind: "lostHp" })),
  进入濒死后: "进入濒死后",
  附着元素后: "附着元素后",
  回复生命点数后: "回复生命点数后",
  造成或受到伤害后: "造成或受到伤害后",
  受到元素伤害前: (元素: ElementName) =>
    ({ 事件: "伤害结算前", 元素 }) as const,
  附着元素前: (元素: ElementName) => ({ 事件: "附着元素前", 元素 }) as const,
  进入开始阶段: "进入开始阶段",
  进入结束阶段: "进入结束阶段",
  指定或成为攻击牌目标后: "指定或成为攻击牌目标后",
  出牌阶段伤害: new 数值(() => ({ kind: "playDamage" })),
  出牌阶段: "出牌阶段",
  出牌阶段使用手牌后: "出牌阶段使用手牌后",
  攻击牌指定目标后: "攻击牌指定目标后",
  对其他存活角色造成伤害后: "对其他存活角色造成伤害后",
  攻击牌造成伤害后: "攻击牌造成伤害后",
  受到攻击牌伤害后: "受到攻击牌伤害后",
  受到伤害前: "受到伤害前",
  受到其他角色伤害前: "受到其他角色伤害前",
  受到有来源伤害前: "受到有来源伤害前",
  摸牌阶段: "摸牌阶段",
  行动点: new 数值(() => ({ kind: "ap" })),
  生命: new 数值(() => ({ kind: "hp" })),
  手牌: {
    zones: ["手牌区"],
    花色为: (suit: (typeof 花色)[number]) => ({
      suit,
      zones: ["手牌区"] as const,
    }),
  },
  角色牌上: (pile: string) => ({ pile }),
  手牌或装备: {
    zones: ["手牌区", "装备区"],
    花色为: (suit: (typeof 花色)[number]) => ({
      suit,
      zones: ["手牌区", "装备区"] as const,
    }),
  },
} as const;
export const 可摸牌数 = new 数值(() => ({ kind: "available" }));
export const 取较小值 = (a: 数值, b: Amount) => a.取小(b);
export const 伤害目标有装备 =
  (subtype?: EquipmentSubtype): Build<Predicate> =>
  () => ({ kind: "equipped", ...(subtype ? { subtype } : {}) });
export const 每回合 = (每回合: number) => ({ 每回合 });
export const 每阶段 = (每阶段: number) => ({ 每阶段 });
export const 攻击范围内的其它角色 = "attackRange";
export const 其它角色 = "others";
export const 存活角色 = "living";

class 已弃单牌 {
  readonly kind = "已弃单牌";
  constructor(readonly build: Build<ReturnType<typeof reference>>) {}
}
class 角色集合 {
  readonly kind = "角色集合";
  constructor(readonly build: Build<ReturnType<typeof reference>>) {}
}
export function 选择多名角色(
  pool: "others" | "living" | "attackRange",
  范围: { 最少: number; 最多: number | "每人消耗一点行动点"; 距离?: 1 },
): Declaration<角色集合> {
  return {
    input: {
      kind: "characters",
      pool,
      minimum: 范围.最少,
      maximum: typeof 范围.最多 === "number" ? 范围.最多 : "paid",
      ...(范围.距离 ? { distance: 范围.距离 } : {}),
    },
    bind: (key) => new 角色集合((s) => reference(key, s)),
  };
}
export function 依次(集合: 角色集合, 执行: (人: 角色) => Step): Step {
  const key = Symbol("逐个角色");
  const body = 执行(new 角色((s) => reference(key, s)));
  return (s) => {
    const name = `逐个角色${s.size}`;
    return {
      kind: "each",
      actors: 集合.build(s),
      name,
      body: body(new Map(s).set(key, name)),
    };
  };
}
export function 重复(count: Amount, body: Step): Step {
  return (s) => ({ kind: "repeat", count: numberOf(count, s), body: body(s) });
}
class 同花色费用 {
  readonly kind = "同花色费用";
  constructor(readonly build: Build<ReturnType<typeof reference>>) {}
}
export function 弃置同花色手牌(count: number): Declaration<同花色费用> {
  const { input } = 声明选牌(自己的.手牌, count, true, "花色");
  return { input, bind: (key) => new 同花色费用((s) => reference(key, s)) };
}
type Binding = 同花色费用 | 角色集合 | 已弃单牌 | 数值 | 角色 | 单牌 | 牌集合;
interface Declaration<T extends Binding> {
  input: Input;
  bind: (key: symbol) => T;
}
export function 弃牌或消耗行动点(
  子类型: EquipmentSubtype,
  cost: number,
): Declaration<数值> {
  return {
    input: { kind: "alternative", 子类型, cost },
    bind: (key) => new 数值((s) => reference(key, s)),
  };
}
export function 交换装备(双方: 角色集合, 然后: (牌数差: 数值) => Step): Step {
  const key = Symbol("牌数差");
  const body = 然后(new 数值((s) => reference(key, s)));
  return (s) => {
    const name = `牌数差${s.size}`;
    return {
      kind: "swapEquipment",
      actors: 双方.build(s),
      name,
      body: body(new Map(s).set(key, name)),
    };
  };
}
export function 行动点(cost: number | "全部"): Declaration<数值> {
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
  pool: "others" | "living" | "attackRange",
  count: 1,
  条件: { 自己手牌至少?: number; 目标手牌至少?: number } = {},
): Declaration<角色> {
  if (count !== 1) throw new Error("需要单个角色");
  return {
    input: { kind: "character", pool, ...条件 },
    bind: (key) => new 角色((s) => reference(key, s)),
  };
}
export function 弃置全部牌(range: typeof 自己的.手牌或装备): Declaration<数值> {
  return {
    input: {
      kind: "cards",
      range: { zones: [...range.zones] },
      minimum: 0,
      all: true,
      discard: true,
    },
    bind: (key) => new 牌集合((s) => reference(key, s)).张数,
  };
}
export function 弃置一张牌(
  range: typeof 自己的.手牌 | typeof 自己的.手牌或装备,
  要求?:
    | { 花色: (typeof 花色)[number] }
    | { 与自己放置的牌同花色: string }
    | { 本回合不同类型: true }
    | { 子类型: EquipmentSubtype },
): Declaration<已弃单牌> {
  return {
    input: { kind: "paidCard", zones: [...range.zones], ...要求 },
    bind: (key) => new 已弃单牌((s) => reference(key, s)),
  };
}
export function 进行判定(target: 角色) {
  function compare(
    yes: Step,
    no: Step,
    ref?: { field: "花色" | "颜色"; card: 已弃单牌 },
  ): Step {
    return (s) => ({
      kind: "judge",
      target: target.build(s),
      test: ref ? { field: ref.field, card: ref.card.build(s) } : "黑色",
      yes: yes(s),
      no: no(s),
    });
  }
  return {
    按颜色: ({ 黑色, 红色 }: { 黑色: Step; 红色: Step }) => compare(黑色, 红色),
    比较: (
      card: 已弃单牌,
      field: "花色" | "颜色",
      { 相同, 不同 }: { 相同: Step; 不同: Step },
    ) => compare(相同, 不同, { field, card }),
  };
}
export function 若为自己(actor: 角色, yes: Step, no: Step): Step {
  return (s) => ({
    kind: "ifSelf",
    actor: actor.build(s),
    yes: yes(s),
    no: no(s),
  });
}
type 选择范围 =
  | Extract<Extract<Instruction, { kind: "pickTarget" }>["pool"], string>
  | 角色;
export function 必选一名角色(pool: 选择范围, 选中: (人: 角色) => Step): Step {
  return 选取目标(pool, 选中, { required: true });
}
export function 至多选择(
  pool: 选择范围,
  maximum: Amount,
  逐个: (人: 角色) => Step,
): Step {
  return 选取目标(pool, 逐个, { maximum });
}
export function 可选一名角色(pool: 选择范围, 选中: (人: 角色) => Step): Step {
  return 选取目标(pool, 选中, {});
}
function 选取目标(
  pool: 选择范围,
  选中: (人: 角色) => Step,
  options: { maximum?: Amount; required?: true },
): Step {
  const key = Symbol("角色");
  const body = 选中(new 角色((s) => reference(key, s)));
  return (s) => {
    const name = `角色${s.size}`;
    const ref = typeof pool === "string" ? pool : pool.build(s);
    if (typeof ref !== "string" && ref.kind !== "variable")
      throw new Error("候选需要已绑定角色");
    return {
      kind: "pickTarget",
      ...(options.required ? { required: true as const } : {}),
      ...(options.maximum !== undefined
        ? { maximum: numberOf(options.maximum, s) }
        : {}),
      pool: ref,
      name,
      body: body(new Map(s).set(key, name)),
    };
  };
}
export function 选择牌(
  filter:
    | ReturnType<typeof 自己的.手牌.花色为>
    | ReturnType<typeof 自己的.手牌或装备.花色为>
    | typeof 自己的.手牌,
  count: 1,
): Declaration<单牌> {
  if (count !== 1) throw new Error("需要单张牌");
  return {
    input: {
      kind: "card",
      ...("suit" in filter ? { suit: filter.suit } : {}),
      zones: [...filter.zones],
    },
    bind: (key) => new 单牌((s) => reference(key, s)),
  };
}
export function 选择若干牌(
  owner: 角色,
  pile: string,
  minimum = 1,
): Declaration<牌集合> {
  return {
    input: {
      kind: "cards",
      range: { owner: owner.build(new Map()), pile },
      minimum,
    },
    bind: (key) => new 牌集合((s) => reference(key, s)),
  };
}
type 自有牌区 = { zones: readonly ("手牌区" | "装备区")[] } | { pile: string };
type 数量 = Amount | { 最少: number; 最多: Amount };
function 声明选牌(
  range: 自有牌区,
  count: 数量,
  discard: boolean,
  同组?: "花色",
): Declaration<牌集合> {
  let bounds: { 最少: number; 最多: Amount };
  if (typeof count === "number") {
    bounds = { 最少: count, 最多: count };
  } else if (count instanceof 数值) {
    bounds = { 最少: 1, 最多: count };
  } else {
    bounds = count;
  }
  const { 最少, 最多 } = bounds;
  return {
    input: {
      kind: "cards",
      range:
        "pile" in range
          ? { owner: { kind: "self" }, pile: range.pile }
          : { zones: [...range.zones] },
      minimum: 最少,
      maximum: numberOf(最多, new Map()),
      ...(count instanceof 数值 ? { exact: true as const } : {}),
      ...(同组 ? { 同组 } : {}),
      ...(discard ? { discard: true as const } : {}),
    },
    bind: (key) => new 牌集合((s) => reference(key, s)),
  };
}
export const 选取牌 = (range: 自有牌区, count: 数量) =>
  声明选牌(range, count, false);
export function 弃置牌(
  range: 自有牌区,
  count: 数量,
  要求?: { 同组: "花色" },
): Declaration<数值> {
  const choice = 声明选牌(range, count, true, 要求?.同组);
  return { input: choice.input, bind: (key) => choice.bind(key).张数 };
}
function 抵消伤害(count: Amount): Step {
  return (scope) => ({ kind: "reduceDamage", count: numberOf(count, scope) });
}
type Declarations = Record<string, Declaration<Binding>>;
type Bound<D extends Declarations> = {
  [K in keyof D]: ReturnType<D[K]["bind"]>;
};
export const 取消本次 = ({ 取消本次 }: { 取消本次: Step }) => 取消本次;
type 牌区条件 = NonNullable<AutomaticResponse["有牌"]>;
type 响应时机 = Extract<AutomaticResponse["时机"], string>;
export function 当有牌<T extends 响应时机>(
  时机: T,
  有牌: 牌区条件 & {
    持有者:
      | "自己"
      | (T extends "其他角色进入结束阶段"
          ? "阶段角色"
          : T extends "受到有来源伤害前"
            ? "伤害来源"
            : never);
  },
  效果: (
    牌: 牌集合,
    能力: T extends "受到有来源伤害前" ? { 取消本次: Step } : unknown,
  ) => Step,
): AutomaticResponse {
  const key = Symbol("区域牌");
  const 取消本次: Step = () => ({ kind: "cancel", event: "伤害结算前" });
  const step = 效果(new 牌集合((s) => reference(key, s)), { 取消本次 });
  return { 时机, 有牌, 效果: step(new Map([[key, "区域牌"]])) };
}
export function 当(
  时机: "受到有来源伤害前",
  效果: (能力: { 抵消伤害: typeof 抵消伤害; 取消本次: Step }) => Step,
  条件?: { 来源在攻击范围内: true },
): AutomaticResponse;
export function 当(
  时机: Exclude<响应时机, "受到有来源伤害前">,
  效果: () => Step,
): AutomaticResponse;
export function 当(
  时机: Extract<AutomaticResponse["时机"], { 元素: unknown }>,
  效果: (能力: { 取消本次: Step }) => Step,
): AutomaticResponse;
export function 当(
  时机: AutomaticResponse["时机"],
  效果: (能力: { 取消本次: Step; 抵消伤害: typeof 抵消伤害 }) => Step,
  条件?: { 来源在攻击范围内: true },
): AutomaticResponse {
  const 取消本次: Step = () => {
    if (时机 === "受到有来源伤害前")
      return { kind: "cancel", event: "伤害结算前" };
    if (typeof 时机 === "string" || !("元素" in 时机))
      throw new Error("该时机不能取消");
    return { kind: "cancel", event: 时机.事件 };
  };
  return { 时机, ...条件, 效果: 效果({ 取消本次, 抵消伤害 })(new Map()) };
}
export function 移入角色牌上后(
  条件: Omit<Extract<AutomaticResponse["时机"], { 事件: "牌移动后" }>, "事件">,
  执行: (牌: 牌集合, 持有者: 角色) => Step,
): AutomaticResponse {
  const cards = Symbol("区域牌"),
    owner = Symbol("持有者");
  const body = 执行(
    new 牌集合((s) => reference(cards, s)),
    new 角色((s) => reference(owner, s)),
  );
  return {
    时机: { 事件: "牌移动后", ...条件 },
    效果: body(
      new Map([
        [cards, "区域牌"],
        [owner, "持有者"],
      ]),
    ),
  };
}
export const 曾发动 = (skill: string) => () => ({
  kind: "activated" as const,
  skill,
});
export const 减少行动点上限 =
  (count: Amount): Step =>
  (s) => ({ kind: "reduceAPLimit", count: numberOf(count, s) });
export function 失去积分后(
  名称: string,
  曾发动: string,
  执行: (数量: 数值) => Step,
): AutomaticResponse {
  return {
    时机: { 事件: "失去积分", 名称, 曾发动 },
    效果: 执行(new 数值(() => ({ kind: "variable", name: "失去数量" })))(
      new Map(),
    ),
  };
}
export const 减少生命上限 =
  (count: Amount): Step =>
  (s) => ({ kind: "reduceHPLimit", count: numberOf(count, s) });
export const 本回合禁止其他角色 =
  (operations: ("使用手牌" | "打出手牌")[], ...cards: string[]): Step =>
  () => ({ kind: "restrictOthers", operations, cards });
export const 自动 = { fields: {}, automatic: true } as const;
export function 可选<D extends Declarations>(fields: D) {
  return { fields };
}
const 伤害响应 = {
  抵消伤害,
  取消本次: () => ({ kind: "cancel", event: "伤害结算前" }) as const,
};
const 判定响应 = {
  重判: (): Instruction => ({ kind: "replaceJudgment" }),
  替代:
    (牌: 单牌): Step =>
    (scope) => ({ kind: "replaceJudgment", card: 牌.build(scope) }),
};
const 攻击响应 = {
  攻击目标: new 角色(() => ({ kind: "variable", name: "攻击目标" })),
  增加伤害:
    (amount: number): Step =>
    () => ({ kind: "boostAttack", amount }),
  附着:
    (element: ElementName | "神之眼"): Step =>
    () => ({ kind: "infuseAttack", element }),
};
type 区域响应能力 = {
  任意角色进入开始阶段: unknown;
  其他角色使用手牌后: unknown;
  其他角色进入结束阶段: { 距离一的其他角色: 角色集合 };
  任意角色指定攻击目标后: {
    增加伤害: typeof 攻击响应.增加伤害;
    禁止响应: (...cards: string[]) => Step;
    可交回: (继续: Step) => Step;
  };
};
export function 事件角色有牌<T extends keyof 区域响应能力>(
  时机: T,
  条件: {
    名称: string;
    自己放置: true;
    同类型?: T extends "其他角色使用手牌后" ? true : never;
  },
  执行: (牌: 牌集合, 持有者: 角色, 能力: 区域响应能力[T]) => Step,
): AutomaticResponse {
  const cards = Symbol(),
    owner = Symbol(),
    near = Symbol();
  const 人 = new 角色((s) => reference(owner, s));
  const step = 执行(new 牌集合((s) => reference(cards, s)), 人, {
    增加伤害: 攻击响应.增加伤害,
    禁止响应:
      (...cards: string[]) =>
      () => ({ kind: "blockResponses" as const, cards }),
    距离一的其他角色: new 角色集合((s) => reference(near, s)),
    可交回:
      (继续: Step): Step =>
      (s) => ({
        kind: "select" as const,
        chooser: 人.build(s),
        owner: 人.build(s),
        zones: ["角色牌上方" as const],
        pile: 条件.名称,
        count: numberOf(1, s),
        ...bindCards((牌) => 顺序(移入手牌(牌, 自己), 继续))(s),
        otherwise: 无操作(s),
      }),
  });
  return {
    时机,
    有牌: {
      持有者: "事件角色",
      ...条件,
      ...(时机 === "其他角色进入结束阶段"
        ? { 距离一的其他角色: true as const }
        : {}),
    },
    效果: step(
      new Map([
        [cards, "区域牌"],
        [owner, "持有者"],
        [near, "邻近角色"],
      ]),
    ),
  };
}
export function 发动后本回合(
  时机: "攻击牌指定目标后",
  执行: (
    能力: Omit<typeof 攻击响应, "攻击目标"> & {
      禁止响应: (...cards: string[]) => Step;
    },
  ) => Step,
): AutomaticResponse;
export function 发动后本回合(
  时机: "使用攻击牌后",
  执行: () => Step,
): AutomaticResponse;
export function 发动后本回合(
  时机: "攻击牌指定目标后" | "使用攻击牌后",
  执行: (
    能力: Omit<typeof 攻击响应, "攻击目标"> & {
      禁止响应: (...cards: string[]) => Step;
    },
  ) => Step,
): AutomaticResponse {
  return {
    时机,
    本回合已发动: true,
    效果: 执行({
      ...攻击响应,
      禁止响应:
        (...cards) =>
        () => ({ kind: "blockResponses", cards }),
    })(new Map()),
  };
}
const 伤害目标 = new 角色(() => ({ kind: "variable", name: "伤害目标" }));
const 全场伤害响应 = {
  伤害目标,
  抵消伤害,
  增加伤害:
    (count: Amount): Step =>
    (scope) => ({ kind: "increaseDamage", count: numberOf(count, scope) }),
  若有来源: (存在: (来源: 角色) => Step, 否则: Step): Step => {
    const 有来源 = 存在(伤害来源);
    return (s) => ({
      kind: "ifSource",
      consequent: 有来源(s),
      otherwise: 否则(s),
    });
  },
};
const 阶段事件 = {
  阶段角色: new 角色(() => ({ kind: "variable", name: "阶段角色" })),
};
const 事件数值 = (name: string) => new 数值(() => ({ kind: "variable", name }));
const 回复事件 = {
  回复点数: 事件数值("回复点数"),
  后续回复点数: 事件数值("后续回复点数"),
};
const 伤害事件 = {
  造成点数: 事件数值("造成点数"),
  受到点数: 事件数值("受到点数"),
};
type Capabilities = {
  其他角色进入开始阶段: typeof 阶段事件;
  进入出牌阶段: unknown;
  其他角色进入出牌阶段: typeof 阶段事件;
  其他角色结束出牌阶段: typeof 阶段事件;
  其他角色进入结束阶段: typeof 阶段事件;
  获得手牌后: unknown;
  摸牌阶段外获得牌后: unknown;
  进入濒死后: unknown;
  附着元素后: unknown;
  回复生命点数后: typeof 回复事件;
  受到伤害后: { 后续受到点数: 数值 };
  造成或受到伤害后: typeof 伤害事件;
  任意角色受到伤害前: typeof 全场伤害响应;
  扩散反应后: unknown;
  格挡响应后: { 响应来源: 角色 };
  攻击牌指定目标后: typeof 攻击响应;
  对其他存活角色造成伤害后: { 伤害目标: 角色 };
  判定结果生效前: typeof 判定响应;
  攻击牌造成伤害后: { 伤害目标: 角色 };
  对其他角色造成伤害后: { 伤害目标: 角色 };
  存活角色受到伤害后: { 伤害目标: 角色 };

  进入开始阶段: unknown;
  进入结束阶段: unknown;
  指定或成为攻击牌目标后: unknown;
  出牌阶段: unknown;
  摸牌阶段: unknown;
  出牌阶段使用手牌后: unknown;
  受到攻击牌伤害后: unknown;
  受到伤害前: typeof 伤害响应;
  受到其他角色伤害前: typeof 伤害响应;
  受到有来源伤害前: typeof 伤害响应;
};
export function 定义技能<
  T extends Program["时机"],
  D extends Declarations = Record<never, never>,
>(
  definition: Omit<Program, "类型" | "时机" | "条件" | "发动" | "效果"> &
    (
      | { 类型: "锁定技"; 发动: typeof 自动 }
      | { 类型: "普通技" | "限定技"; 发动: { fields: D; automatic?: never } }
    ) & {
      时机: T;
      条件?: T extends "出牌阶段使用手牌后"
        ? (event: ReturnType<typeof cardEvent>) => Build<Predicate>
        : () => Build<Predicate>;
      效果: (bindings: Bound<D>, event: Capabilities[T]) => Step;
    },
): Program {
  const capabilities: Capabilities = {
    其他角色进入开始阶段: 阶段事件,
    进入出牌阶段: {},
    其他角色进入出牌阶段: 阶段事件,
    其他角色结束出牌阶段: 阶段事件,
    其他角色进入结束阶段: 阶段事件,
    获得手牌后: {},
    摸牌阶段外获得牌后: {},
    进入濒死后: {},
    附着元素后: {},
    回复生命点数后: 回复事件,
    受到伤害后: { 后续受到点数: 事件数值("后续受到点数") },
    造成或受到伤害后: 伤害事件,
    任意角色受到伤害前: 全场伤害响应,
    扩散反应后: {},
    格挡响应后: {
      响应来源: new 角色(() => ({ kind: "variable", name: "响应来源" })),
    },
    攻击牌指定目标后: 攻击响应,
    对其他存活角色造成伤害后: { 伤害目标 },
    判定结果生效前: 判定响应,
    攻击牌造成伤害后: { 伤害目标 },
    对其他角色造成伤害后: { 伤害目标 },
    存活角色受到伤害后: { 伤害目标 },
    进入开始阶段: {},
    进入结束阶段: {},
    指定或成为攻击牌目标后: {},
    出牌阶段: {},
    摸牌阶段: {},
    出牌阶段使用手牌后: {},
    受到攻击牌伤害后: {},
    受到伤害前: 伤害响应,
    受到其他角色伤害前: 伤害响应,
    受到有来源伤害前: 伤害响应,
  };
  const { 发动, 效果, 条件, ...metadata } = definition;
  const current = Symbol("使用的牌");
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
    ...(条件
      ? { 条件: 条件(cardEvent(current))(new Map([[current, "current"]])) }
      : {}),
    效果: 效果(bindings, capabilities[definition.时机])(scope),
  });
}

export const 免费用牌 =
  (count: Amount): Step =>
  (s) => ({ kind: "freeCards", count: numberOf(count, s) });
export const 本回合增加攻击范围 =
  (count: Amount): Step =>
  (s) => ({ kind: "extraRanges", count: numberOf(count, s) });
export function 本回合禁止(
  target: 角色,
  rule: Extract<Instruction, { kind: "restrict" }>["rule"],
): Step {
  return (s) => ({ kind: "restrict", target: target.build(s), rule });
}
export const 无操作: Step = () => ({ kind: "sequence", steps: [] });
export function 顺序(first: Step, ...rest: Step[]): Step {
  return (scope) => ({
    kind: "sequence",
    steps: [first, ...rest].map((step) => step(scope)),
  });
}
export function 如果(
  test: Build<Extract<Instruction, { kind: "if" }>["test"]>,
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
export function 增加护盾(count: Amount, target = 自己): Step {
  return (s) => ({
    kind: "shield",
    target: target.build(s),
    count: numberOf(count, s),
  });
}
export function 进入状态(target: 角色, status: string): Step {
  return (s) => ({ kind: "status", target: target.build(s), status });
}
export function 附着元素(target: 角色, element: ElementName): Step {
  return (s) => ({ kind: "attach", target: target.build(s), element });
}
export function 脱离全部状态(target: 角色): Step {
  return (s) => ({ kind: "clearStatuses", target: target.build(s) });
}
export function 褪去附着元素(target: 角色): Step {
  return (s) => ({ kind: "clearAura", target: target.build(s) });
}
export const 褪去本次附着 = { kind: "clearEventAura" } as const;
export function 减少行动点(count: Amount, target = 自己): Step {
  return (scope) => ({
    kind: "loseAP",
    target: target.build(scope),
    count: numberOf(count, scope),
  });
}
type 可跳过阶段 = "摸牌阶段" | "出牌阶段" | "弃牌阶段";
export function 跳过阶段(
  target: 角色,
  first: 可跳过阶段,
  ...rest: 可跳过阶段[]
): Step {
  return (scope) => ({
    kind: "skipPhases",
    target: target.build(scope),
    phases: [first, ...rest],
  });
}
export function 回复行动点(count: Amount, target = 自己): Step {
  return (scope) => ({
    kind: "restoreAP",
    target: target.build(scope),
    count: numberOf(count, scope),
  });
}
export function 获得积分(point: string, count: Amount, target = 自己): Step {
  return (scope) => ({
    kind: "gainPoints",
    point,
    target: target.build(scope),
    count: numberOf(count, scope),
  });
}
export function 本回合距离({
  从,
  到,
  设为,
}: {
  从: 角色;
  到: 角色;
  设为: number;
}): Step {
  return (scope) => ({
    kind: "turnDistance",
    from: 从.build(scope),
    to: 到.build(scope),
    distance: 设为,
  });
}
export function 回复生命(count: Amount, target = 自己): Step {
  return (scope) => ({
    kind: "heal",
    target: target.build(scope),
    count: numberOf(count, scope),
  });
}
export function 移入弃牌堆(cards: 牌集合): Step {
  return (s) => ({ kind: "toDiscard", cards: cards.build(s) });
}
export function 展示牌(cards: 牌集合): Step {
  return (s) => ({ kind: "reveal", cards: cards.build(s) });
}
function bindCards(build: (牌: 牌集合) => Step) {
  const key = Symbol("牌集合");
  const body = build(new 牌集合((s) => reference(key, s)));
  return (scope: Scope) => {
    const name = `牌集合${scope.size}`;
    return { name, body: body(new Map(scope).set(key, name)) };
  };
}
export const 存活角色数 = new 数值(() => ({ kind: "living" }));
export const 本次移牌张数为 =
  (count: number): Build<Predicate> =>
  () => ({ kind: "movedCount", count });
export const 观看并分置牌堆顶底 =
  (count: Amount, group?: "花色"): Step =>
  (s) => ({
    kind: "splitDeck",
    count: numberOf(count, s),
    ...(group ? { group } : {}),
  });
export const 阵亡: Step = () => ({ kind: "defeat" });
export const 自己或 = (角色: 角色) => 角色;
export function 若牌堆已有同点数(
  pile: string,
  cards: 牌集合,
  yes: Step,
  no: Step,
): Step {
  return (s) => ({
    kind: "ifSameRank",
    pile,
    cards: cards.build(s),
    yes: yes(s),
    no: no(s),
  });
}
export function 按颜色分配(
  cards: 牌集合,
  执行: (获得: 牌集合, 交给: 牌集合) => Step,
): Step {
  const a = Symbol(),
    b = Symbol();
  const body = 执行(
    new 牌集合((s) => reference(a, s)),
    new 牌集合((s) => reference(b, s)),
  );
  return (s) => {
    const first = `获得${s.size}`,
      second = `交给${s.size}`;
    return {
      kind: "splitColor",
      cards: cards.build(s),
      first,
      second,
      body: body(new Map(s).set(a, first).set(b, second)),
    };
  };
}
export function 展示牌堆顶(count: Amount, build: (牌: 牌集合) => Step): Step {
  const bind = bindCards(build);
  return (s) => ({ kind: "revealTop", count: numberOf(count, s), ...bind(s) });
}
export function 筛选花色(
  cards: 牌集合,
  条件: "与当前卡牌相同" | "在集合中重复",
  build: (牌: 牌集合) => Step,
): Step {
  const bind = bindCards(build);
  return (s) => ({
    kind: "filterSuit",
    cards: cards.build(s),
    match: 条件 === "与当前卡牌相同" ? "current" : "repeated",
    ...bind(s),
  });
}
export function 弃置(cards: 牌集合): Step {
  return (scope) => ({ kind: "discard", cards: cards.build(scope) });
}
export function 逐张(cards: 牌集合, 执行: (单张: 牌集合) => Step): Step {
  const bind = bindCards(执行);
  return (s) => ({ kind: "eachCard", cards: cards.build(s), ...bind(s) });
}
export function 从获得的牌中选一张(选中: (牌: 牌集合) => Step): Step {
  const body = 选取区域牌(
    { 选择者: 自己, 持有者: 自己, 区域: ["手牌区"], 张数: 1 },
    选中,
  );
  return (s) => {
    const op = body(s);
    if (op.kind !== "select") throw new Error("需要区域选牌");
    return { ...op, gained: true };
  };
}
export function 选取区域牌(
  {
    选择者,
    持有者,
    区域,
    同花色,
    同点数,
    子类型,
    张数,
  }: {
    选择者: 角色;
    持有者: 角色;
    同花色?: 同花色费用;
    同点数?: 牌集合;
    子类型?: EquipmentSubtype;
    区域: readonly ("手牌区" | "装备区" | "判定区")[];
    张数: Amount;
  },
  选中: (牌: 牌集合) => Step,
  放弃?: Step,
): Step {
  const key = Symbol("选牌");
  const body = 选中(new 牌集合((s) => reference(key, s)));
  return (scope) => {
    const name = `选牌${scope.size}`;
    return {
      kind: "select",
      chooser: 选择者.build(scope),
      owner: 持有者.build(scope),
      zones: [...区域],
      ...(同花色 ? { suitOf: 同花色.build(scope) } : {}),
      ...(同点数 ? { rankOf: 同点数.build(scope) } : {}),
      ...(子类型 ? { subtype: 子类型 } : {}),
      count: numberOf(张数, scope),
      name,
      body: body(new Map(scope).set(key, name)),
      ...(放弃 ? { otherwise: 放弃(scope) } : {}),
    };
  };
}
export function 可追加弃牌(执行: (数量: 数值) => Step): Step {
  const key = Symbol(),
    body = 执行(new 数值((s) => reference(key, s)));
  return (s) => {
    const name = `额外弃牌数${s.size}`;
    return {
      kind: "extraDiscard",
      name,
      body: body(new Map(s).set(key, name)),
    };
  };
}
export function 其他角色轮流弃牌(
  初始: Amount,
  递增: number,
  未弃置: (人: 角色) => Step,
): Step {
  const key = Symbol(),
    body = 未弃置(new 角色((s) => reference(key, s)));
  return (s) => {
    const name = `弃牌者${s.size}`;
    return {
      kind: "relay",
      initial: numberOf(初始, s),
      increment: 递增,
      name,
      body: body(new Map(s).set(key, name)),
    };
  };
}
export function 对距离一的其他角色(中心: 角色, 执行: (人: 角色) => Step): Step {
  const key = Symbol(),
    body = 执行(new 角色((s) => reference(key, s)));
  return (s) => {
    const name = `邻近角色${s.size}`;
    return {
      kind: "nearby",
      center: 中心.build(s),
      name,
      body: body(new Map(s).set(key, name)),
    };
  };
}
export function 请求打出(人: 角色, 名称: string, 未打出: Step): Step {
  const request = 轮流打出(人, 自己, { 名称 }, () => 未打出);
  return (s) => {
    const op = request(s);
    if (op.kind !== "alternate") throw new Error("缺少打出声明");
    return { ...op, once: true };
  };
}
export function 轮流打出(
  先手: 角色,
  后手: 角色,
  要求: { 名称: string } | { 子类型: "攻击牌" },
  停止: (停止者: 角色, 另一方: 角色) => Step,
): Step {
  const a = Symbol("停止者"),
    b = Symbol("另一方");
  const body = 停止(
    new 角色((s) => reference(a, s)),
    new 角色((s) => reference(b, s)),
  );
  return (s) => {
    const stopped = `停止者${s.size}`,
      other = `另一方${s.size}`;
    return {
      kind: "alternate",
      first: 先手.build(s),
      second: 后手.build(s),
      requirement: 要求,
      stopped,
      other,
      body: body(new Map(s).set(a, stopped).set(b, other)),
    };
  };
}
export function 拼点(
  发起者: 角色,
  对手: 角色,
  结果: { 赢: Step; 平: Step; 输: Step },
): Step {
  const 选手牌 = (人: 角色, 继续: (牌: 牌集合) => Step) =>
    选取区域牌({ 选择者: 人, 持有者: 人, 区域: ["手牌区"], 张数: 1 }, 继续);
  return 选手牌(发起者, (先手) =>
    选手牌(对手, (后手) => (s) => ({
      kind: "duel",
      initiator: 发起者.build(s),
      opponent: 对手.build(s),
      first: 先手.build(s),
      second: 后手.build(s),
      赢: 结果.赢(s),
      平: 结果.平(s),
      输: 结果.输(s),
    })),
  );
}
export function 对首名目标(build: (target: 角色) => Step) {
  const key = Symbol("首名目标");
  const body = build(new 角色((s) => reference(key, s)));
  return {
    kind: "firstTarget" as const,
    body: body(new Map([[key, "首名目标"]])),
  };
}
export function 移入手牌(cards: 牌集合, target = 自己): Step {
  return (s) => ({
    kind: "gain",
    cards: cards.build(s),
    target: target.build(s),
  });
}
export function 将(card: 单牌 | 牌集合) {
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
export const 弃牌堆 = (count: Amount) => ({
  count,
  source: "discard" as const,
});
export const 置于牌堆顶 =
  (count: Amount, order: typeof 任意顺序): Build<Lane> =>
  (s) => ({ kind: "top", count: numberOf(count, s), order });
export function 观看({
  count,
  source,
}: ReturnType<typeof 牌堆顶 | typeof 弃牌堆>) {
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

export function 流失生命(count: Amount): Step {
  return (s) => ({ kind: "loseHp", count: numberOf(count, s) });
}
export function 回复生命至(value: number): Step {
  return () => ({ kind: "healTo", value });
}
export function 消耗全部(
  resource: Extract<Instruction, { kind: "consume" }>["resource"],
  执行: (x: 数值) => Step,
): Step {
  const key = Symbol("消耗");
  const body = 执行(new 数值((s) => reference(key, s)));
  return (s) => {
    const name = `消耗${s.size}`;
    return {
      kind: "consume",
      resource,
      name,
      body: body(new Map(s).set(key, name)),
    };
  };
}
type 结束效果 = Extract<Instruction, { kind: "endPhase" }>["effects"][number];
export function 本回合结束阶段(first: 结束效果, ...rest: 结束效果[]): Step {
  return () => ({ kind: "endPhase", effects: [first, ...rest] });
}
export function 造成伤害({
  来源 = 自己,
  目标,
  点数,
  元素,
  若未进入濒死,
}: {
  若未进入濒死?: Step;
  来源?: 角色;
  目标: 角色;
  点数: Amount;
  元素?: ElementName | "神之眼";
}): Step {
  return (scope) => {
    const damage = {
      kind: "damage" as const,
      source: 来源.build(scope),
      target: 目标.build(scope),
      count: numberOf(点数, scope),
      ...(元素 ? { element: 元素 } : {}),
    };
    return 若未进入濒死
      ? { kind: "trackDamage", damage, notDying: 若未进入濒死(scope) }
      : damage;
  };
}
function bindActor(name: "目标" | "事件角色", build: (actor: 角色) => Step) {
  const key = Symbol(name);
  const body = build(new 角色((scope) => reference(key, scope)));
  const result = body(new Map([[key, name]]));
  return simpleCardStep.parse({
    kind: "bindActor",
    binding: name,
    body: result.kind === "sequence" ? result.steps : [result],
  });
}
export const 对每名目标 = (build: (target: 角色) => Step) =>
  bindActor("目标", build);
export const 对事件角色 = (build: (target: 角色) => Step) =>
  bindActor("事件角色", build);
export const 立即执行 = (step: Step) => simpleCardStep.parse(step(new Map()));
export const 抵消本次伤害 = (count: Amount) => 立即执行(抵消伤害(count));
export const 移除所选目标 = { kind: "removeTargets" } as const;
export const 移除自己这个目标 = { kind: "cancelTarget" } as const;
export function 选项(label: string, body: Step, cost?: { 弃置手牌: Amount }) {
  return (scope: Scope) => ({
    label,
    body: body(scope),
    ...(cost ? { discard: numberOf(cost.弃置手牌, scope) } : {}),
  });
}
type Option = ReturnType<typeof 选项>;
export function 令(chooser: 角色) {
  return {
    选择其一:
      (first: Option, second: Option, ...others: Option[]): Step =>
      (scope) => ({
        kind: "choose",
        chooser: chooser.build(scope),
        options: [first, second, ...others].map((build) => build(scope)),
      }),
  };
}
