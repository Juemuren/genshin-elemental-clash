import * as z from "zod";
import { 元素 } from "../domain";
import { noAura } from "./conditions";
import { lane } from "./inputs";
import { condition, numberNode, variable } from "./numeric";
import { actor, equipmentSubtype, name } from "./references";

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
