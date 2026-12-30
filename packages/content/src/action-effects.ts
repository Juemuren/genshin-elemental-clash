import { cardTemplates, skillTemplates } from "@gec/data/templates";
import type { PointTemplate } from "@gec/dsl";
import type { Instruction, Numeric } from "@gec/dsl/ir";
import type { CardStep } from "@gec/dsl/language/card-effects";
import { points } from "./points";
import { statuses } from "./statuses";

type Step = Instruction | CardStep;
type Branch =
  | { kind: "choice"; options: ActionEffects[] }
  | { kind: "firstTarget"; body: ActionEffects }
  | { kind: "repeat"; times: number; body: ActionEffects }
  | { kind: "alternate"; body: ActionEffects };

// 只提取公开模板中的效果，不在这里指定收益、选择目标或执行规则。
function describe() {
  return {
    cost: 0,
    spendAll: false,
    equipment: "",
    damage: 0,
    elemental: false,
    branches: [] as Branch[],
    selfDamage: 0,
    selfHeal: 0,
    healTo: 0,
    targetShield: 0,
    targetAP: 0,
    heal: 0,
    shield: 0,
    restoreAP: 0,
    draw: 0,
    targetDraw: 0,
    drawPerDiscard: false,
    loseHp: 0,
    reduction: 0,
    rescueOthers: false,
    selfRescue: false,
    clearAura: false,
    clearStatuses: false,
    clearEventAura: false,
    cancelTarget: false,
    status: false,
    denyAction: false,
    defeat: false,
    steal: false,
    remove: false,
    giftReduction: 0,
  };
}
type Description = ReturnType<typeof describe>;
export type ActionEffects = Readonly<Description>;
const unknown: ActionEffects = describe();
// 只折叠与局面无关的表达式。动态量由模拟执行器按当时的绑定和局面求值。
function constant(n: Numeric): number | undefined {
  switch (n.kind) {
    case "literal":
      return n.value;
    case "variable":
    case "living":
    case "phaseAP":
    case "zoneCount":
    case "lostHp":
    case "length":
    case "hp":
    case "ap":
    case "available":
    case "playDamage":
      return undefined;
    case "add":
    case "subtract":
    case "multiply":
    case "minimum":
    case "floorDivide": {
      const left = constant(n.left);
      const right = constant(n.right);
      if (left === undefined || right === undefined) return;
      switch (n.kind) {
        case "add":
          return left + right;
        case "subtract":
          return Math.max(0, left - right);
        case "multiply":
          return left * right;
        case "minimum":
          return Math.min(left, right);
        case "floorDivide":
          return right ? Math.floor(left / right) : undefined;
        default:
          return n satisfies never;
      }
    }
    default:
      return n satisfies never;
  }
}
const literal = (n: Numeric) => constant(n) ?? 0;

function describeSteps(steps: readonly Step[]): Description {
  const out = describe();
  for (const step of steps) collect(out, step);
  return out;
}

// 从 Zod 推导哪些字段含有子指令。可选分支也必须提供访问函数，不能靠省略回调跳过。
type Nested =
  | Step
  | Step[]
  | { body: Step }
  | { body: Step }[]
  | Record<string, Step[]>;
type ChildKeys<T> = T extends Step
  ? {
      [K in keyof T]-?: NonNullable<T[K]> extends Nested ? K : never;
    }[keyof T]
  : never;
type Leaf<T extends Step = Step> = T extends Step
  ? ChildKeys<T> extends never
    ? T
    : never
  : never;

function visit<T extends Step>(
  node: T,
  handlers: { [K in ChildKeys<T>]: (value: T[K]) => void },
) {
  let key: ChildKeys<T>;
  for (key in handlers) handlers[key](node[key]);
}

function collect(out: Description, op: Step): void {
  const apply = (step: Step) => collect(out, step);
  const sequence = (steps: Step[]) => steps.forEach(apply);
  const options: ActionEffects[] = [];
  function option(step?: Step) {
    if (step) options.push(describeSteps([step]));
  }
  switch (op.kind) {
    case "sequence":
      visit(op, { steps: sequence });
      return;
    case "bindActor":
      visit(op, { body: sequence });
      return;
    case "firstTarget":
      visit(op, {
        body(step) {
          out.branches.push({
            kind: "firstTarget",
            body: describeSteps([step]),
          });
        },
      });
      return;
    case "byColor":
    case "bySuit":
      visit(op, {
        cases: (cases) =>
          options.push(...Object.values(cases).map(describeSteps)),
      });
      break;
    case "trackDamage":
      visit(op, { damage: apply, notDying: option });
      break;
    case "if":
    case "ifSource":
      visit(op, { consequent: option, otherwise: option });
      break;
    case "ifSelf":
    case "ifSameRank":
    case "judge":
      visit(op, { yes: option, no: option });
      break;
    case "duel":
      visit(op, { 赢: option, 平: option, 输: option });
      break;
    case "choose":
      visit(op, {
        options(entries) {
          for (const entry of entries) option(entry.body);
        },
      });
      break;
    case "repeat": {
      const times = constant(op.count);
      visit(op, {
        body(step) {
          if (times === undefined) option(step);
          else
            out.branches.push({
              kind: "repeat",
              times,
              body: describeSteps([step]),
            });
        },
      });
      break;
    }
    case "alternate":
      visit(op, {
        stop: (stop) =>
          out.branches.push({
            kind: "alternate",
            body: describeSteps([stop.body]),
          }),
      });
      return;
    case "consume":
    case "each":
    case "swapEquipment":
    case "pickTarget":
    case "splitColor":
    case "revealTop":
    case "eachCard":
    case "filterSuit":
    case "extraDiscard":
    case "relay":
    case "nearby":
      // 资源、命中数量或目标在执行时才确定，先估计一次，模拟时读取实际结算结果。
      visit(op, { body: option });
      break;
    case "select": {
      const { body, otherwise } = op;
      if (
        body.kind === "gain" &&
        body.cards.name === op.name &&
        body.target.kind === "self"
      ) {
        out.steal ||= op.chooser.kind === "self" && op.owner.kind !== "self";
        if (
          op.owner.kind === "source" &&
          op.chooser.kind === "source" &&
          otherwise?.kind === "reduceDamage"
        )
          out.giftReduction = literal(otherwise.count);
      }
      if (
        body.kind === "discard" &&
        body.cards.name === op.name &&
        op.owner.kind !== "self"
      )
        out.remove = true;
      visit(op, { body: option, otherwise: option });
      break;
    }
    default:
      collectLeaf(out, op);
      return;
  }
  // 互斥分支不能把各项收益分别取最大值后相加，留到目标和局面已知时再评分。
  if (options.length) out.branches.push({ kind: "choice", options });
}

// 含子指令的节点不能进入这里。给现有指令新增分支时，也必须先实现遍历。
function collectLeaf(out: Description, op: Leaf) {
  switch (op.kind) {
    case "damage":
      if (op.target.kind === "self") out.selfDamage += literal(op.count);
      else {
        out.damage += literal(op.count);
        out.elemental ||= !!op.element;
      }
      return;
    case "heal":
      out[op.target.kind === "self" ? "selfHeal" : "heal"] += literal(op.count);
      return;
    case "healTo":
      out.healTo = Math.max(out.healTo, op.value);
      return;
    case "shield":
      out[op.target.kind === "self" ? "shield" : "targetShield"] += literal(
        op.count,
      );
      return;
    case "restoreAP":
      out[op.target.kind === "self" ? "restoreAP" : "targetAP"] += literal(
        op.count,
      );
      return;
    case "draw":
      out[op.target.kind === "self" ? "draw" : "targetDraw"] += literal(
        op.count,
      );
      return;
    case "reduceDamage":
      out.reduction += literal(op.count);
      return;
    case "loseHp":
      out.loseHp += literal(op.count);
      return;
    case "defeat":
      out.defeat = true;
      return;
    case "clearAura":
    case "clearStatuses":
    case "status":
    case "cancelTarget":
    case "clearEventAura":
      out[op.kind] = true;
      return;
    case "attach":
      out.elemental = true;
      return;
    case "move":
      out.remove ||= op.target.kind !== "self";
      return;
    case "skipPhases":
    case "loseAP":
      out.denyAction ||= op.target.kind !== "self";
      return;
    case "endPhase":
      for (const effect of op.effects) {
        if ("摸取牌" in effect) out.draw += effect.摸取牌;
        else if ("增加生命点数" in effect) out.selfHeal += effect.增加生命点数;
        else if ("增加护盾点数" in effect) out.shield += effect.增加护盾点数;
        else effect satisfies never;
      }
      return;
    // 绑定的牌不一定来自手牌。选择者和归属明确时在 select 估计，否则只读模拟后的手牌、装备变化。
    case "gain":
    case "discard":
    case "toDiscard":
    case "distribute":
    case "splitDeck":
      return;
    // 响应链修改尚未结算的事件，完成响应后统一按存活、HP、护盾、附着和状态估值。
    // 移除锦囊目标的收益取决于原锦囊和所选角色，不能当成自己闪避攻击。
    case "removeTargets":
    case "boostAttack":
    case "infuseAttack":
    case "increaseDamage":
    case "replaceJudgment":
    case "blockResponses":
    case "cancel":
      return;
    // 仅改变后续可选操作或成本。搜索从模拟局面重新生成候选，不能假定一定会使用优惠。
    case "freeCards":
    case "extraRanges":
    case "restrictOthers":
    case "restrict":
    case "turnDistance":
    case "skip":
      return;
    // 按模拟后实际剩余的上限、行动点和积分估值，不把可能溢出的增减量算两遍。
    case "reduceHPLimit":
    case "reduceAPLimit":
    case "gainPoints":
      return;
    // 展示本身不转移资源，也不能在采样前推测暗牌内容。
    case "reveal":
      return;
    default:
      throw new Error("未知的策略效果", { cause: op satisfies never });
  }
}

const cards = new Map<string, ActionEffects>();
for (const [name, card] of cardTemplates) {
  const out = describe();
  if (card.类型 === "装备牌") out.equipment = card.子类型;
  else {
    if (typeof card.费用 === "number") out.cost = card.费用;
    for (const step of card.使用?.效果 ?? []) collect(out, step);
    const trigger = card.打出?.触发;
    if (
      typeof trigger === "object" &&
      "进入状态" in trigger &&
      trigger.进入状态 === "濒死状态"
    ) {
      out.selfRescue = true;
      out.rescueOthers = trigger.角色 === "任意角色";
    }
    const response = describeSteps(card.打出?.效果 ?? []);
    out.cancelTarget ||= response.cancelTarget;
    out.clearEventAura ||= response.clearEventAura;
    out.reduction = Math.max(out.reduction, response.reduction);
  }
  cards.set(name, out);
}
const skills = new Map<string, ActionEffects>();
for (const [name, skill] of skillTemplates) {
  // 自动响应和持续修正随模拟生效。转化出牌在评分时按转化后的牌处理。
  if (!("效果" in skill)) continue;
  const out = describe();
  const op = skill.效果;
  collect(out, op);
  for (const { input } of skill.发动) {
    if (input.kind !== "pay") continue;
    if (input.cost === "全部") out.spendAll = true;
    else out.cost += input.cost;
  }
  if (op.kind === "draw" && op.count.kind === "length") {
    const binding = op.count.cards.name;
    out.drawPerDiscard = skill.发动.some(
      ({ name, input }) =>
        name === binding && input.kind === "cards" && input.discard === true,
    );
  }
  skills.set(name, out);
}

export const cardEffects = (name: string): ActionEffects =>
  cards.get(name) ?? unknown;
export const skillEffects = (name: string): ActionEffects =>
  skills.get(name) ?? unknown;

// 积分和状态始终公开，缺少定义说明局面与规则不一致。
function requireEffect<T>(rules: Readonly<Record<string, T>>, name: string) {
  const rule = Object.hasOwn(rules, name) ? rules[name] : undefined;
  if (!rule) throw new Error(`缺少效果定义：${name}`);
  return rule;
}

export const pointEffects = (name: string) =>
  requireEffect<PointTemplate>(points, name);
export const statusEffects = (name: string) => requireEffect(statuses, name);
