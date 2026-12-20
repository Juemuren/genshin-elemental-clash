import * as z from "zod";
import { 元素, 花色 } from "../domain";

const equipmentSubtype = z.enum(["武器牌", "防具牌", "翅膀牌", "宝物牌"]);
export type EquipmentSubtype = z.infer<typeof equipmentSubtype>;
const name = z.string().trim().min(1);

import { condition, type Numeric, numberNode, variable } from "./numeric";

export { condition, type Numeric, numberNode };

import { queries } from "./query-schema";

const actor = z.union([
  variable,
  z.strictObject({ kind: z.enum(["self", "source"]) }),
]);
const noAura = z.strictObject({ kind: z.literal("noAura") });
const predicate = z.discriminatedUnion("kind", [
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
const input = z.discriminatedUnion("kind", [
  z.strictObject({
    kind: z.literal("cards"),
    range: z.union([
      z.strictObject({ owner: actor, pile: name }),
      z.strictObject({ zones: z.array(z.enum(["手牌区", "装备区"])).min(1) }),
    ]),
    minimum: z.int().nonnegative(),
    maximum: numberNode.optional(),
    exact: z.literal(true).optional(),
    all: z.literal(true).optional(),
    同组: z.literal("花色").optional(),
    discard: z.literal(true).optional(),
  }),
  z.strictObject({
    kind: z.literal("pay"),
    cost: z.union([z.int().positive(), z.literal("全部")]),
  }),
  z.strictObject({
    kind: z.literal("spend"),
    minimum: z.int().positive(),
    maximum: numberNode,
  }),
  z.strictObject({
    kind: z.literal("characters"),
    pool: z.enum(["others", "living", "attackRange"]),
    distance: z.literal(1).optional(),
    minimum: z.int().positive(),
    maximum: z.union([z.int().positive(), z.literal("paid")]),
  }),
  z.strictObject({
    kind: z.literal("alternative"),
    cost: z.int().positive(),
    子类型: equipmentSubtype,
  }),
  z.strictObject({
    kind: z.literal("character"),
    pool: z.enum(["others", "living", "attackRange"]),
    自己手牌至少: z.int().positive().optional(),
    目标手牌至少: z.int().positive().optional(),
  }),
  z.strictObject({
    kind: z.literal("paidCard"),
    zones: z.array(z.enum(["手牌区", "装备区"])).min(1),
    子类型: equipmentSubtype.optional(),
    与自己放置的牌同花色: name.optional(),
    花色: z.enum(花色).optional(),
    本回合不同类型: z.literal(true).optional(),
  }),
  z.strictObject({
    kind: z.literal("card"),
    zones: z.array(z.enum(["手牌区", "装备区"])).min(1),
    suit: z.enum(花色).optional(),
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
const damage = z.strictObject({
  kind: z.literal("damage"),
  source: actor,
  target: actor,
  count: numberNode,
  element: z.union([z.enum(元素), z.literal("神之眼")]).optional(),
});
export const direct = z.discriminatedUnion("kind", [
  z.strictObject({
    kind: z.literal("skipPhases"),
    target: actor,
    phases: z.array(z.enum(["摸牌阶段", "出牌阶段", "弃牌阶段"])).min(1),
  }),
  z.strictObject({ kind: z.literal("status"), target: actor, status: name }),
  z.strictObject({
    kind: z.literal("attach"),
    target: actor,
    element: z.enum(元素),
  }),
  z.strictObject({
    kind: z.enum(["clearStatuses", "clearAura"]),
    target: actor,
  }),
  damage,
  z.strictObject({ kind: z.literal("reduceDamage"), count: numberNode }),
  z.strictObject({
    kind: z.enum(["draw", "heal", "restoreAP", "shield", "loseAP"]),
    target: actor,
    count: numberNode,
  }),
]);
export type Direct = z.infer<typeof direct>;
const endEffect = z.union([
  z.strictObject({ 摸取牌: z.int().positive() }),
  z.strictObject({ 增加生命点数: z.int().positive() }),
  z.strictObject({ 增加护盾点数: z.int().positive() }),
]);
export const instruction = z.discriminatedUnion("kind", [
  z.strictObject({
    kind: z.literal("trackDamage"),
    damage,
    get notDying() {
      return instruction;
    },
  }),
  z.strictObject({
    kind: z.literal("endPhase"),
    effects: z.array(endEffect).min(1),
  }),
  z.strictObject({
    kind: z.enum(["freeCards", "extraRanges"]),
    count: numberNode,
  }),
  z.strictObject({
    kind: z.literal("restrictOthers"),
    cards: z.array(name).min(1),
    operations: z.array(z.enum(["使用手牌", "打出手牌"])).min(1),
  }),
  z.strictObject({
    kind: z.literal("blockResponses"),
    cards: z.array(name).min(1),
  }),
  z.strictObject({ kind: z.literal("reduceHPLimit"), count: numberNode }),
  z.strictObject({ kind: z.literal("reduceAPLimit"), count: numberNode }),
  z.strictObject({ kind: z.literal("loseHp"), count: numberNode }),
  z.strictObject({ kind: z.literal("healTo"), value: z.int().positive() }),
  z.strictObject({
    kind: z.literal("consume"),
    resource: z.union([
      z.enum(["护盾", "装备区"]),
      z.strictObject({ pile: name, owner: z.literal("阶段角色").optional() }),
    ]),
    name,
    get body() {
      return instruction;
    },
  }),
  z.strictObject({
    kind: z.literal("ifSelf"),
    actor,
    get yes() {
      return instruction;
    },
    get no() {
      return instruction;
    },
  }),
  z.strictObject({
    kind: z.enum(["each", "swapEquipment"]),
    actors: variable,
    name,
    get body() {
      return instruction;
    },
  }),
  z.strictObject({
    kind: z.literal("repeat"),
    count: numberNode,
    get body() {
      return instruction;
    },
  }),
  z.strictObject({
    kind: z.literal("judge"),
    target: actor,
    test: z.union([
      z.literal("黑色"),
      z.strictObject({ field: z.enum(["花色", "颜色"]), card: variable }),
    ]),
    get yes() {
      return instruction;
    },
    get no() {
      return instruction;
    },
  }),
  z.strictObject({
    kind: z.literal("pickTarget"),
    pool: z.union([
      variable,
      z.enum([
        "存活角色",
        "距离为一的其它角色",
        "附着水元素的角色",
        "距离为一的角色",
        "自己或距离为一",
        "其它角色",
        "攻击范围内的其它角色",
      ]),
    ]),
    maximum: numberNode.optional(),
    required: z.literal(true).optional(),
    name,
    get body() {
      return instruction;
    },
  }),
  z.strictObject({
    kind: z.enum(["discard", "toDiscard", "reveal"]),
    cards: variable,
  }),
  z.strictObject({
    kind: z.literal("splitDeck"),
    group: z.literal("花色").optional(),
    count: numberNode,
  }),
  z.strictObject({ kind: z.literal("defeat") }),
  z.strictObject({
    kind: z.literal("ifSameRank"),
    cards: variable,
    pile: name,
    get yes() {
      return instruction;
    },
    get no() {
      return instruction;
    },
  }),
  z.strictObject({
    kind: z.literal("splitColor"),
    cards: variable,
    first: name,
    second: name,
    get body() {
      return instruction;
    },
  }),
  z.strictObject({
    kind: z.literal("revealTop"),
    count: numberNode,
    name,
    get body() {
      return instruction;
    },
  }),
  z.strictObject({
    kind: z.literal("eachCard"),
    cards: variable,
    name,
    get body() {
      return instruction;
    },
  }),
  z.strictObject({
    kind: z.literal("filterSuit"),
    cards: variable,
    match: z.enum(["current", "repeated"]),
    name,
    get body() {
      return instruction;
    },
  }),
  z.strictObject({
    kind: z.literal("extraDiscard"),
    name,
    get body() {
      return instruction;
    },
  }),
  z.strictObject({
    kind: z.literal("relay"),
    initial: numberNode,
    increment: z.int().positive(),
    name,
    get body() {
      return instruction;
    },
  }),
  z.strictObject({
    kind: z.literal("nearby"),
    center: actor,
    name,
    get body() {
      return instruction;
    },
  }),
  z.strictObject({
    kind: z.literal("alternate"),
    once: z.literal(true).optional(),
    first: actor,
    second: actor,
    requirement: z.union([
      z.strictObject({ 名称: name }),
      z.strictObject({ 子类型: z.literal("攻击牌") }),
    ]),
    stopped: name,
    other: name,
    get body() {
      return instruction;
    },
  }),
  z.strictObject({
    kind: z.literal("duel"),
    initiator: actor,
    opponent: actor,
    first: variable,
    second: variable,
    get 赢() {
      return instruction;
    },
    get 平() {
      return instruction;
    },
    get 输() {
      return instruction;
    },
  }),
  z.strictObject({
    kind: z.literal("select"),
    suitOf: variable.optional(),
    rankOf: variable.optional(),
    pile: name.optional(),
    gained: z.literal(true).optional(),
    subtype: equipmentSubtype.optional(),
    owner: actor,
    chooser: actor,
    zones: z.array(z.enum(["手牌区", "装备区", "判定区", "角色牌上方"])).min(1),
    count: numberNode,
    name,
    get body() {
      return instruction;
    },
    get otherwise() {
      return instruction.optional();
    },
  }),
  z.strictObject({
    kind: z.literal("gainPoints"),
    target: actor,
    point: name,
    count: numberNode,
  }),
  z.strictObject({
    kind: z.literal("boostAttack"),
    amount: z.int().positive(),
  }),
  z.strictObject({
    kind: z.literal("infuseAttack"),
    element: z.union([z.enum(元素), z.literal("神之眼")]),
  }),
  z.strictObject({
    kind: z.literal("replaceJudgment"),
    card: variable.optional(),
  }),
  z.strictObject({
    kind: z.literal("cancel"),
    event: z.enum(["伤害结算前", "附着元素前"]),
  }),
  z.strictObject({
    kind: z.literal("restrict"),
    target: actor,
    rule: z.union([
      z.strictObject({
        操作: z.literal("发动普通技"),
        对象: z.literal("本技能").optional(),
      }),
      z.strictObject({ 操作: z.literal("造成伤害"), 对象: z.literal("自己") }),
      z.strictObject({
        操作: z.literal("成为目标"),
        子类型: z.literal("攻击牌"),
      }),
    ]),
  }),
  z.strictObject({
    kind: z.literal("turnDistance"),
    from: actor,
    to: actor,
    distance: z.int().positive(),
  }),
  ...direct.options,
  z.strictObject({
    kind: z.literal("choose"),
    chooser: actor,
    get options() {
      return z
        .array(
          z.strictObject({
            label: name,
            discard: numberNode.optional(),
            body: instruction,
          }),
        )
        .min(2);
    },
  }),
  z.strictObject({ kind: z.literal("gain"), cards: variable, target: actor }),
  z.strictObject({
    kind: z.literal("move"),
    card: variable,
    target: actor,
    pile: name,
    face: z.enum(["正面", "背面"]),
  }),
  z.strictObject({
    kind: z.literal("distribute"),
    source: z.enum(["top", "discard"]),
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
      return z.array(instruction);
    },
  }),
  z.strictObject({
    kind: z.literal("increaseDamage"),
    count: numberNode,
  }),
  z.strictObject({
    kind: z.literal("ifSource"),
    get consequent() {
      return instruction;
    },
    get otherwise() {
      return instruction;
    },
  }),
  z.strictObject({
    kind: z.literal("if"),
    test: z.union([
      condition,
      noAura,
      z.strictObject({ kind: z.literal("activated"), skill: name }),
    ]),
    get consequent() {
      return instruction;
    },
    get otherwise() {
      return instruction.optional();
    },
  }),
]);
export type Instruction = z.infer<typeof instruction>;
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
    for (const entry of entries) {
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
      validateProgram(entry, ctx);
    }
  });
export type AutomaticResponse = z.infer<typeof responses>[number];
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
export function validateProgram(
  p: Program | AutomaticResponse | { 时机: "用牌"; 效果: Instruction },
  ctx: z.RefinementCtx,
) {
  const fail = (message: string) => ctx.addIssue({ code: "custom", message });
  if (
    "发动" in p &&
    p.类型 === "锁定技" &&
    (p.发动.length || p.时机 === "出牌阶段" || p.时机 === "摸牌阶段")
  )
    fail("锁定技须由事件触发且不能要求玩家支付或选取目标");
  let hasSource =
    p.时机 === "受到有来源伤害前" || p.时机 === "受到其他角色伤害前";
  const beforeDamage = hasSource || p.时机 === "受到伤害前";
  const otherPhase =
    p.时机 === "其他角色进入开始阶段" ||
    p.时机 === "其他角色进入出牌阶段" ||
    p.时机 === "其他角色结束出牌阶段" ||
    p.时机 === "其他角色进入结束阶段";
  const symbols = new Map<string, Input["kind"] | "number">();
  if (typeof p.时机 === "object" && p.时机.事件 === "失去积分")
    symbols.set("失去数量", "number");
  if ("有牌" in p && p.有牌) {
    symbols.set("区域牌", "cards");
    if (p.有牌.持有者 === "事件角色") symbols.set("持有者", "character");
    if (p.有牌.距离一的其他角色) symbols.set("邻近角色", "characters");
  }
  if (typeof p.时机 === "object" && p.时机.事件 === "牌移动后") {
    symbols.set("区域牌", "cards");
    symbols.set("持有者", "character");
  }
  if (p.时机 === "摸牌阶段外获得牌后") symbols.set("获得的牌", "cards");
  const used = new Set<string>();
  const paid = new Set<string>();
  function requireSymbol(
    id: string,
    type: "character" | "card" | "cards" | "number",
  ) {
    const binding = symbols.get(id);
    if (
      type === "number"
        ? binding !== "pay" && binding !== "spend" && binding !== "number"
        : binding !== type
    )
      fail(`绑定 ${id} 不属于 ${type}`);
  }
  function numeric(n: Numeric): void {
    switch (n.kind) {
      case "phaseAP":
        if (!otherPhase) fail("缺少阶段角色");
        return;
      case "lostHp":
      case "zoneCount":
        if (!("发动" in p)) fail("该查询需要技能程序");
        if (n.kind === "zoneCount" && n.owner === "阶段角色" && !otherPhase)
          fail("当前时机没有阶段角色");
        return;
      case "length":
        requireSymbol(n.cards.name, "cards");
        return;
      case "living":
      case "literal":
      case "hp":
      case "ap":
      case "playDamage":
      case "available":
        return;
      case "variable":
        requireSymbol(n.name, "number");
        return;
      case "floorDivide":
      case "subtract":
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
  const damaged =
    p.时机 === "对其他角色造成伤害后" ||
    p.时机 === "存活角色受到伤害后" ||
    p.时机 === "攻击牌造成伤害后" ||
    p.时机 === "对其他存活角色造成伤害后";
  if (p.时机 === "用牌") symbols.set("首名目标", "character");
  else if ("发动" in p) {
    if (p.条件) {
      conditionScope(p.条件, false);
    }
    if (beforeDamage) symbols.set("伤害", "number");
    for (const { input } of p.发动)
      if ((input.kind === "spend" || input.kind === "cards") && input.maximum)
        numeric(input.maximum);
    symbols.delete("伤害");
    if (otherPhase) symbols.set("阶段角色", "character");
    if (p.时机 === "回复生命点数后") {
      symbols.set("回复点数", "number");
      symbols.set("后续回复点数", "number");
    }
    if (p.时机 === "受到伤害后") symbols.set("后续受到点数", "number");
    if (p.时机 === "造成或受到伤害后") {
      symbols.set("造成点数", "number");
      symbols.set("受到点数", "number");
    }
    if (damaged || p.时机 === "任意角色受到伤害前")
      symbols.set("伤害目标", "character");
    if (p.时机 === "格挡响应后") symbols.set("响应来源", "character");
    if (p.时机 === "攻击牌指定目标后") symbols.set("攻击目标", "character");
    for (const { name, input } of p.发动) {
      if (
        input.kind === "cards" &&
        input.exact &&
        (!input.maximum || input.minimum !== 1)
      )
        fail("定量选牌需要明确张数");
      if (
        input.kind === "cards" &&
        input.all &&
        (input.maximum || input.minimum || input.同组 || !input.discard)
      )
        fail("弃置全部不能另行指定张数或分组");
      if (input.kind === "cards" && input.discard) paid.add(name);
      if (symbols.has(name)) fail(`重复绑定：${name}`);
      if (
        input.kind === "characters" &&
        input.pool === "attackRange" &&
        input.distance
      )
        fail("不能同时指定两种距离条件");
      if (
        input.kind === "characters" &&
        typeof input.maximum === "number" &&
        input.minimum > input.maximum
      )
        fail("目标数量范围无效");
      if (input.kind === "alternative" && p.发动.length !== 1)
        fail("备选费用须独立声明");
      if (
        input.kind === "paidCard" &&
        input.花色 &&
        (input.子类型 || input.本回合不同类型 || input.与自己放置的牌同花色)
      )
        fail("单牌条件冲突");
      if (input.kind === "paidCard" && input.子类型 && input.本回合不同类型)
        fail("单牌条件冲突");
      if (input.kind === "characters" && input.maximum === "paid") {
        if (used.has("pay")) fail("按人数付费不能重复声明行动点");
        used.add("pay");
      }
      if (
        input.kind === "paidCard" &&
        input.与自己放置的牌同花色 &&
        (!damaged || input.子类型 || input.本回合不同类型)
      )
        fail("同花色费用需要唯一条件和伤害目标");
      let slot: string;
      if (input.kind === "characters") {
        slot = "character";
      } else if (input.kind === "spend") {
        slot = "pay";
      } else if (input.kind === "cards" || input.kind === "paidCard") {
        slot = "card";
      } else {
        slot = input.kind;
      }
      if (input.kind === "cards" && "owner" in input.range) {
        if (input.discard && input.range.owner.kind !== "self")
          fail("不能用他人的牌支付费用");
        if (input.range.owner.kind === "variable")
          fail("选牌范围不能引用尚未选择的角色");
        role(input.range.owner);
      }
      if (used.has(slot)) fail(`当前发动协议仅支持一个同类输入：${slot}`);
      used.add(slot);
      symbols.set(name, input.kind === "alternative" ? "number" : input.kind);
    }
  }
  function role(ref: z.infer<typeof actor>) {
    if (ref.kind === "source" && !hasSource)
      fail("当前时机没有已确定的伤害来源");
    if (ref.kind === "variable") requireSymbol(ref.name, "character");
  }
  let cancellation = false;
  function check(step: Instruction): void {
    switch (step.kind) {
      case "swapEquipment":
        if (
          !("发动" in p) ||
          !p.发动.some(
            ({ name, input }) =>
              name === step.actors.name &&
              input.kind === "characters" &&
              input.minimum === 2 &&
              input.maximum === 2,
          )
        )
          fail("交换装备需要两名角色");
        if (symbols.has(step.name)) {
          fail("牌数差不能遮蔽已有引用");
          return;
        }
        symbols.set(step.name, "number");
        check(step.body);
        symbols.delete(step.name);
        return;
      case "each":
        if (symbols.get(step.actors.name) !== "characters")
          fail("遍历需要角色集合");
        if (symbols.has(step.name)) {
          fail("遍历角色不能遮蔽已有引用");
          return;
        }
        symbols.set(step.name, "character");
        check(step.body);
        symbols.delete(step.name);
        return;
      case "repeat":
        numeric(step.count);
        check(step.body);
        return;
      case "judge":
        role(step.target);
        if (
          typeof step.test !== "string" &&
          symbols.get(step.test.card.name) !== "paidCard"
        )
          fail("判定比较需要已支付的单牌");
        check(step.yes);
        check(step.no);
        return;
      case "trackDamage":
        check(step.damage);
        check(step.notDying);
        return;
      case "ifSelf":
        role(step.actor);
        check(step.yes);
        check(step.no);
        return;
      case "freeCards":
      case "extraRanges":
      case "restrictOthers":
        return;
      case "reduceHPLimit":
      case "reduceAPLimit":
      case "loseHp":
        numeric(step.count);
        return;
      case "endPhase":
      case "healTo":
        return;
      case "consume":
        if (
          typeof step.resource === "object" &&
          step.resource.owner &&
          !otherPhase
        )
          fail("缺少阶段角色");
        if (symbols.has(step.name)) {
          fail("消耗数量不能遮蔽已有引用");
          return;
        }
        symbols.set(step.name, "number");
        check(step.body);
        symbols.delete(step.name);
        return;
      case "splitDeck":
        numeric(step.count);
        return;
      case "defeat":
        return;
      case "ifSameRank":
        requireSymbol(step.cards.name, "cards");
        check(step.yes);
        check(step.no);
        return;
      case "splitColor":
        requireSymbol(step.cards.name, "cards");
        if (
          step.first === step.second ||
          symbols.has(step.first) ||
          symbols.has(step.second)
        ) {
          fail("分配结果必须分别绑定");
          return;
        }
        symbols.set(step.first, "cards");
        symbols.set(step.second, "cards");
        check(step.body);
        symbols.delete(step.first);
        symbols.delete(step.second);
        return;
      case "pickTarget":
        if (typeof step.pool === "object") role(step.pool);
        if (step.maximum) {
          numeric(step.maximum);
          if (step.required) fail("多目标选择不能指定单人必选");
        }
        if (symbols.has(step.name)) {
          fail("目标不能遮蔽已有引用");
          return;
        }
        symbols.set(step.name, "character");
        check(step.body);
        symbols.delete(step.name);
        return;
      case "eachCard":
      case "filterSuit":
      case "revealTop":
        if (step.kind !== "revealTop") {
          if (
            step.kind === "filterSuit" &&
            step.match === "current" &&
            p.时机 !== "用牌"
          )
            fail("缺少当前卡牌");
          if (paid.has(step.cards.name)) fail("已支付的牌只能引用张数");
          requireSymbol(step.cards.name, "cards");
        } else numeric(step.count);
        if (symbols.has(step.name)) {
          fail("牌集合不能遮蔽已有引用");
          return;
        }
        symbols.set(step.name, "cards");
        check(step.body);
        symbols.delete(step.name);
        return;
      case "extraDiscard":
        if (symbols.has(step.name)) {
          fail("弃牌数不能遮蔽已有引用");
          return;
        }
        symbols.set(step.name, "number");
        check(step.body);
        symbols.delete(step.name);
        return;
      case "relay":
      case "nearby":
        if (step.kind === "relay") numeric(step.initial);
        else role(step.center);
        if (symbols.has(step.name)) {
          fail("角色不能遮蔽已有引用");
          return;
        }
        symbols.set(step.name, "character");
        check(step.body);
        symbols.delete(step.name);
        return;
      case "alternate":
        role(step.first);
        role(step.second);
        if (
          step.stopped === step.other ||
          symbols.has(step.stopped) ||
          symbols.has(step.other)
        ) {
          fail("轮流打出的角色绑定冲突");
          return;
        }
        symbols.set(step.stopped, "character");
        symbols.set(step.other, "character");
        check(step.body);
        symbols.delete(step.stopped);
        symbols.delete(step.other);
        return;
      case "duel":
        role(step.initiator);
        role(step.opponent);
        for (const ref of [step.first, step.second]) {
          if (paid.has(ref.name)) fail("已支付的牌只能引用张数");
          requireSymbol(ref.name, "cards");
        }
        check(step.赢);
        check(step.平);
        check(step.输);
        return;
      case "select":
        if (step.suitOf) {
          const ref = step.suitOf.name;
          if (
            step.rankOf ||
            step.pile ||
            step.gained ||
            step.subtype ||
            !("发动" in p) ||
            !p.发动.some(
              ({ input, name }) =>
                name === ref &&
                input.kind === "cards" &&
                input.同组 === "花色" &&
                input.minimum > 0 &&
                input.discard,
            )
          )
            fail("花色需要非空同花色弃牌费用");
        }
        if (
          step.zones.includes("角色牌上方") !== !!step.pile ||
          (step.pile && step.zones.length !== 1)
        )
          fail("角色牌上方须指定唯一牌堆");
        if (step.rankOf && (step.gained || step.subtype))
          fail("点数筛选与其他筛选冲突");
        if (step.rankOf) requireSymbol(step.rankOf.name, "cards");
        if (
          step.pile &&
          (!("有牌" in p) ||
            p.有牌?.名称 !== step.pile ||
            step.gained ||
            step.rankOf ||
            step.subtype)
        )
          fail("只能选择当前绑定的角色牌堆");
        if (
          step.gained &&
          (step.subtype ||
            p.时机 !== "摸牌阶段外获得牌后" ||
            step.owner.kind !== "self" ||
            step.chooser.kind !== "self" ||
            step.zones.length !== 1 ||
            step.zones[0] !== "手牌区")
        )
          fail("只能从自己刚获得的手牌中选择");
        role(step.owner);
        role(step.chooser);
        numeric(step.count);
        if (step.count.kind === "literal" && !step.count.value)
          fail("选牌数量必须为正");
        if (symbols.has(step.name)) {
          fail("选牌绑定不能遮蔽已有引用");
          return;
        }
        symbols.set(step.name, "cards");
        check(step.body);
        symbols.delete(step.name);
        if (step.otherwise) check(step.otherwise);
        return;
      case "reveal":
      case "toDiscard":
      case "discard":
        if (paid.has(step.cards.name)) fail("已支付的牌只能引用张数");
        requireSymbol(step.cards.name, "cards");
        return;
      case "choose":
        role(step.chooser);
        if (step.options.every((branch) => branch.discard))
          fail("选择至少需要一个无需弃牌的分支");
        for (const branch of step.options) {
          if (branch.discard) numeric(branch.discard);
          check(branch.body);
        }
        return;
      case "damage":
        role(step.source);
        role(step.target);
        numeric(step.count);
        return;
      case "gain":
        if (paid.has(step.cards.name)) fail("已支付的牌只能引用张数");
        requireSymbol(step.cards.name, "cards");
        role(step.target);
        return;
      case "ifSource": {
        if (p.时机 !== "任意角色受到伤害前" || hasSource)
          fail("当前时机没有待收窄的伤害来源");
        const previous = hasSource;
        hasSource = true;
        check(step.consequent);
        hasSource = previous;
        check(step.otherwise);
        return;
      }
      case "increaseDamage":
      case "reduceDamage":
        if (!beforeDamage && p.时机 !== "任意角色受到伤害前")
          fail("伤害修正只能在伤害结算前使用");
        numeric(step.count);
        return;
      case "sequence":
        step.steps.forEach(check);
        return;
      case "if":
        if (step.test.kind !== "noAura" && step.test.kind !== "activated") {
          numeric(step.test.left);
          numeric(step.test.right);
        }
        check(step.consequent);
        if (step.otherwise) check(step.otherwise);
        return;
      case "skip":
        if (p.时机 !== step.phase) fail("只能跳过当前阶段");
        return;
      case "blockResponses":
      case "boostAttack":
      case "infuseAttack":
        if (
          p.时机 !== "攻击牌指定目标后" &&
          p.时机 !== "任意角色指定攻击目标后"
        )
          fail("只能在攻击牌指定目标后修改该次攻击");
        return;
      case "replaceJudgment": {
        if (p.时机 !== "判定结果生效前") fail("只能在判定结果生效前替换判定牌");
        if (step.card) {
          requireSymbol(step.card.name, "card");
          if (
            !("发动" in p) ||
            !p.发动.some(
              ({ input }) =>
                input.kind === "card" &&
                input.zones.every((z) => z === "手牌区"),
            )
          )
            fail("替换判定牌需要打出手牌");
        }
        return;
      }
      case "cancel":
        if (
          typeof p.时机 === "string"
            ? !beforeDamage || step.event !== "伤害结算前"
            : p.时机.事件 !== step.event
        )
          fail("取消指令与当前事件不匹配");
        if (cancellation) fail("同一响应不能重复取消");
        cancellation = true;
        return;
      case "restrict":
        role(step.target);
        return;
      case "turnDistance":
        role(step.from);
        role(step.to);
        return;
      case "skipPhases":
        if (p.时机 !== "进入开始阶段" || step.target.kind !== "self")
          fail("只能在自己的开始阶段预定后续跳过");
        role(step.target);
        return;
      case "attach":
      case "status":
      case "clearAura":
      case "clearStatuses":
        role(step.target);
        return;
      case "loseAP":
      case "shield":
      case "gainPoints":
      case "restoreAP":
      case "draw":
      case "heal":
        role(step.target);
        numeric(step.count);
        return;
      case "move":
        if (paid.has(step.card.name)) fail("已支付的牌只能引用张数");
        requireSymbol(
          step.card.name,
          symbols.get(step.card.name) === "cards" ? "cards" : "card",
        );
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
  function conditionScope(node: Predicate, previous: boolean): void {
    switch (node.kind) {
      case "equal":
      case "atLeast":
        numeric(node.left);
        numeric(node.right);
        break;
      case "cardName":
        if (p.时机 !== "攻击牌指定目标后" && p.时机 !== "出牌阶段使用手牌后")
          fail("当前时机没有用牌事件");
        break;
      case "exists":
        if (p.时机 !== "出牌阶段使用手牌后") fail("当前时机没有用牌事件");
        conditionScope(node.body, true);
        break;
      case "equipped":
        if (!damaged) fail("当前时机没有伤害目标");
        break;
      case "movedCount":
        if (p.时机 !== "获得手牌后" && p.时机 !== "摸牌阶段外获得牌后")
          fail("需要移牌事件");
        break;
      case "noAura":
        break;
      case "all":
      case "any":
        for (const child of node.terms) conditionScope(child, previous);
        break;
      case "same":
        if (p.时机 !== "出牌阶段使用手牌后") fail("当前时机没有用牌事件");
        if (
          !previous &&
          (node.left === "previous" || node.right === "previous")
        )
          fail("上一张牌尚未收窄");
        break;
      default:
        node satisfies never;
    }
  }
  check(p.效果);
}
