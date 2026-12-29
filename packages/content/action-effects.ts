import { cardTemplates, skillTemplates } from "@gec/data/templates";
import type { Instruction, Numeric } from "@gec/dsl/ir";
import type { CardStep } from "@gec/dsl/language/card-effects";

// 只提取公开模板中的效果，不在这里指定收益、选择目标或执行规则。
function describe() {
  return {
    cost: 0,
    spendAll: false,
    equipment: "",
    damage: 0,
    elemental: false,
    conditionalDamage: 0,
    alternateDamage: 0,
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
    clearEventAura: false,
    cancelTarget: false,
    status: false,
    denyAction: false,
    steal: false,
    remove: false,
    giftReduction: 0,
  };
}
type Description = ReturnType<typeof describe>;
export type ActionEffects = Readonly<Description>;
const unknown: ActionEffects = describe();
const literal = (n: Numeric) => (n.kind === "literal" ? n.value : 0);

// 互斥分支只记录可能造成的伤害上限，不能把各分支的收益相加。
function possibleDamage(op: Instruction): number {
  if (op.kind === "damage") return literal(op.count);
  if (op.kind === "sequence")
    return op.steps.reduce((sum, step) => sum + possibleDamage(step), 0);
  if (op.kind === "if")
    return Math.max(
      possibleDamage(op.consequent),
      op.otherwise ? possibleDamage(op.otherwise) : 0,
    );
  if (op.kind === "duel")
    return Math.max(
      possibleDamage(op.赢),
      possibleDamage(op.平),
      possibleDamage(op.输),
    );
  if (op.kind === "select")
    return Math.max(
      possibleDamage(op.body),
      op.otherwise ? possibleDamage(op.otherwise) : 0,
    );
  if (
    op.kind === "filterSuit" ||
    op.kind === "revealTop" ||
    op.kind === "pickTarget"
  )
    return possibleDamage(op.body);
  return 0;
}

function collect(out: Description, op: Instruction | CardStep) {
  if (op.kind === "sequence" || op.kind === "bindActor") {
    for (const step of op.kind === "sequence" ? op.steps : op.body)
      collect(out, step);
  } else if (op.kind === "firstTarget") collect(out, op.body);
  else if (op.kind === "byColor" || op.kind === "bySuit") {
    for (const branch of Object.values(op.cases)) {
      const effects = describe();
      for (const step of branch) collect(effects, step);
      out.conditionalDamage = Math.max(
        out.conditionalDamage,
        effects.damage,
        effects.conditionalDamage,
      );
      out.denyAction ||= effects.denyAction;
      out.draw = Math.max(out.draw, effects.draw);
      out.targetDraw = Math.max(out.targetDraw, effects.targetDraw);
    }
  } else if (op.kind === "trackDamage") collect(out, op.damage);
  else if (op.kind === "damage") {
    out.damage += literal(op.count);
    out.elemental ||= !!op.element;
  } else if (op.kind === "alternate")
    out.alternateDamage = possibleDamage(op.stop.body);
  else if (op.kind === "select") {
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
    if (body.kind === "discard" && op.owner.kind !== "self") out.remove = true;
    out.conditionalDamage = Math.max(out.conditionalDamage, possibleDamage(op));
  } else if (op.kind === "reduceDamage") out.reduction += literal(op.count);
  else if (op.kind === "draw" && op.target.kind !== "self")
    out.targetDraw += literal(op.count);
  else if (
    op.kind === "heal" ||
    op.kind === "restoreAP" ||
    op.kind === "shield" ||
    op.kind === "draw" ||
    op.kind === "loseHp"
  )
    out[op.kind] += literal(op.count);
  else if (op.kind === "clearAura") out.clearAura = true;
  else if (op.kind === "status") out.status = true;
  else if (op.kind === "move" && op.target.kind !== "self") out.remove = true;
  else if (op.kind === "skipPhases" || op.kind === "loseAP")
    out.denyAction = true;
  else if (
    op.kind === "if" ||
    op.kind === "duel" ||
    op.kind === "pickTarget" ||
    op.kind === "revealTop" ||
    op.kind === "filterSuit"
  )
    out.conditionalDamage = Math.max(out.conditionalDamage, possibleDamage(op));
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
    for (const step of card.打出?.效果 ?? []) {
      if (step.kind === "cancelTarget") out.cancelTarget = true;
      if (step.kind === "clearEventAura") out.clearEventAura = true;
    }
  }
  cards.set(name, out);
}
const skills = new Map<string, ActionEffects>();
for (const [name, skill] of skillTemplates) {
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
