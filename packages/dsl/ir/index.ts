import * as z from "zod";
import { 元素, 花色 } from "../domain";
import { condition, type Numeric, numberNode, variable } from "./numeric";
import { queries } from "./query-schema";
import { validateProgram } from "./validation";

export type { Query, Test } from "./query-schema";
export type { SlotKind } from "./validation";
export { condition, type Numeric, numberNode, validateProgram };

const equipmentSubtype = z.enum(["武器牌", "防具牌", "翅膀牌", "宝物牌"]);
export type EquipmentSubtype = z.infer<typeof equipmentSubtype>;
const name = z.string().trim().min(1);

const actor = z.union([
  variable,
  z.strictObject({ kind: z.enum(["self", "source"]) }),
]);
export type Actor = z.infer<typeof actor>;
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
    position: z.string().optional(),
    success: z.union([
      z.strictObject({ kind: z.literal("continue") }),
      z.strictObject({
        kind: z.literal("repeat"),
        args: z.tuple([z.literal("second"), z.literal("first")]),
      }),
    ]),
    first: actor,
    second: actor,
    requirement: z.union([
      z.strictObject({ 名称: name }),
      z.strictObject({ 子类型: z.literal("攻击牌") }),
    ]),
    stop: z.strictObject({
      stopped: name,
      other: name,
      get body() {
        return instruction;
      },
    }),
  }),
  z.strictObject({
    kind: z.literal("duel"),
    initiator: actor,
    opponent: actor,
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
