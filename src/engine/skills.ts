import type { SkillTemplate } from "../../data/dsl";
import { type Instruction, programSchema } from "../../data/language/ast";
import { branches } from "../../data/language/card-effects";
import { 持续技能 } from "../../data/schemas/skills";
import type { Rulebook } from "./rules";

function checkReferences(node: Instruction, rules: Rulebook): void {
  switch (node.kind) {
    case "status":
      if (
        node.status === rules.rescueStatus ||
        !Object.hasOwn(rules.statuses, node.status)
      )
        throw new Error(`不能直接进入状态：${node.status}`);
      return;
    case "attach":
    case "clearStatuses":
    case "clearAura":
    case "skipPhases":
    case "loseAP":
    case "shield":
      return;
    case "gainPoints":
      if (!Object.hasOwn(rules.points, node.point))
        throw new Error(`引用了未知积分：${node.point}`);
      return;
    case "trackDamage":
      checkReferences(node.notDying, rules);
      return;
    case "freeCards":
    case "extraRanges":
    case "reduceHPLimit":
    case "restrictOthers":
    case "blockResponses":
    case "reduceAPLimit":
    case "loseHp":
    case "healTo":
    case "endPhase":
      return;
    case "ifSelf":
    case "judge":
      checkReferences(node.yes, rules);
      checkReferences(node.no, rules);
      return;
    case "consume":
    case "swapEquipment":
    case "eachCard":
    case "extraDiscard":
    case "relay":
    case "nearby":
    case "each":
    case "repeat":
    case "pickTarget":
    case "filterSuit":
    case "splitColor":
    case "revealTop":
      checkReferences(node.body, rules);
      return;
    case "reveal":
    case "toDiscard":
    case "discard":
      return;
    case "alternate":
      if (
        "名称" in node.requirement &&
        !Object.hasOwn(rules.cards, node.requirement.名称)
      )
        throw new Error("未知的打出牌名");
      checkReferences(node.body, rules);
      return;
    case "duel":
      checkReferences(node.赢, rules);
      checkReferences(node.平, rules);
      checkReferences(node.输, rules);
      return;
    case "select":
      checkReferences(node.body, rules);
      if (node.otherwise) checkReferences(node.otherwise, rules);
      return;
    case "sequence":
      for (const step of node.steps) checkReferences(step, rules);
      return;
    case "ifSource":
    case "splitDeck":
    case "defeat":
      return;
    case "ifSameRank":
      checkReferences(node.yes, rules);
      checkReferences(node.no, rules);
      return;
    case "if":
      checkReferences(node.consequent, rules);
      if (node.otherwise) checkReferences(node.otherwise, rules);
      return;
    case "choose":
      for (const option of node.options) checkReferences(option.body, rules);
      return;
    case "skip":
    case "move":
    case "draw":
    case "heal":
    case "restoreAP":
    case "boostAttack":
    case "infuseAttack":
    case "replaceJudgment":
    case "cancel":
    case "restrict":
    case "turnDistance":
    case "damage":
    case "distribute":
    case "increaseDamage":
    case "reduceDamage":
    case "gain":
      return;
    default:
      node satisfies never;
  }
}
export function registerSkills(
  rules: Rulebook,
  templates: Iterable<SkillTemplate>,
): Rulebook {
  const costs = new Map<string, string>();
  for (const [name, rule] of Object.entries(rules.points)) {
    if (!rule.技能类型) continue;
    if (costs.has(rule.技能类型)) throw new Error("同类技能不能绑定多种积分");
    costs.set(rule.技能类型, name);
  }
  const skills = { ...rules.skills };
  for (const [name, rule] of Object.entries(skills)) {
    if (!rule.program) {
      if (rule.template) {
        const template = 持续技能.parse(rule.template);
        if (template.名称 !== name) throw new Error("规则名与持续技能名不一致");
        skills[name] = { template, pointCost: rule.pointCost };
      }
      continue;
    }
    const program = programSchema.parse(rule.program);
    if (program.名称 !== name) throw new Error("规则名与程序名不一致");
    skills[name] = { program, pointCost: rule.pointCost };
  }
  for (const input of templates) {
    const template =
      "时机" in input ? programSchema.parse(input) : 持续技能.parse(input);
    const name = template.名称;
    if (Object.hasOwn(skills, name)) throw new Error(`重复的技能名称：${name}`);
    Object.defineProperty(skills, name, {
      enumerable: true,
      value: {
        ...("时机" in template ? { program: template } : { template }),
        pointCost: costs.get(template.类型),
      },
    });
  }
  for (const skill of Object.values(skills))
    if (skill.program) {
      checkReferences(skill.program.效果, rules);
      for (const entry of skill.program.响应 ?? [])
        checkReferences(entry.效果, rules);
    } else if (skill.template) {
      for (const conversion of skill.template.当作手牌 ?? []) {
        if (!Object.hasOwn(rules.cards, conversion.当作))
          throw new Error(`未知的转化牌：${conversion.当作}`);
      }
      for (const entry of skill.template.响应 ?? [])
        checkReferences(entry.效果, rules);
    }
  for (const [name, character] of Object.entries(rules.characters)) {
    for (const skill of character.skills) {
      if (!Object.hasOwn(skills, skill))
        throw new Error(`${name}引用了未知技能：${skill}`);
    }
  }
  for (const [name, card] of Object.entries(rules.cards)) {
    if (card.template && "费用" in card.template) {
      for (const action of [card.template.使用, card.template.打出]) {
        if (!action) continue;
        for (const op of action.效果.flatMap(branches)) {
          if (op.kind === "firstTarget") checkReferences(op.body, rules);
          else if (op.kind === "bindActor") {
            for (const step of op.body) checkReferences(step, rules);
          } else if (op.kind === "status") checkReferences(op, rules);
        }
      }
    }
    if (card.template?.类型 !== "装备牌") continue;
    for (const skill of card.template.技能) {
      if (!Object.hasOwn(skills, skill))
        throw new Error(`${name}引用了未知技能：${skill}`);
    }
  }
  // 注册后不保留构建器引用，含函数的运行时规则不能进入解释器。
  return structuredClone({ ...rules, skills });
}
