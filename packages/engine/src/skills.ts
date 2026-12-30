import type { SkillTemplate } from "@gec/dsl";
import {
  type Instruction,
  instruction,
  type Predicate,
  programSchema,
  type SlotKind,
  validateProgram,
} from "@gec/dsl/ir";
import { branches } from "@gec/dsl/language/card-effects";
import { 持续技能 } from "@gec/dsl/schemas/skills";
import type { RequestSite, Rulebook } from "./rules";

// 版本标识用于发现程序变化。外部存档仍须重放并完整核对。
function revision(root: Parameters<typeof validateProgram>[0]) {
  const data = JSON.stringify(root, (key, value) =>
    key === "position" ? undefined : value,
  );
  let hash = 2166136261;
  for (let i = 0; i < data.length; i++)
    hash = Math.imul(hash ^ data.charCodeAt(i), 16777619);
  return `1-${(hash >>> 0).toString(16)}`;
}

function slotKind(kind: SlotKind) {
  switch (kind) {
    case "alternative":
    case "pay":
    case "spend":
      return "number";
    case "paidCard":
      return "card";
    case "card":
    case "cards":
    case "character":
    case "characters":
    case "number":
      return kind;
    default:
      return kind satisfies never;
  }
}

function checkCard(rules: Rulebook, location: string, name: string) {
  if (!Object.hasOwn(rules.cards, name))
    throw new Error(`${location}：未知手牌：${name}`);
}
function checkPredicate(node: Predicate, rules: Rulebook, path: string) {
  if (node.kind === "cardName") checkCard(rules, path, node.name);
  if (node.kind === "exists") checkPredicate(node.body, rules, `${path}.body`);
  if (node.kind === "all" || node.kind === "any")
    for (const [i, child] of node.terms.entries())
      checkPredicate(child, rules, `${path}.terms.${i}`);
}
function checkReference(node: Instruction, rules: Rulebook, location: string) {
  if (
    node.kind === "status" &&
    (node.status === rules.rescueStatus ||
      !Object.hasOwn(rules.statuses, node.status))
  )
    throw new Error(`${location}：不能直接进入状态：${node.status}`);
  if (node.kind === "gainPoints" && !Object.hasOwn(rules.points, node.point))
    throw new Error(`${location}：引用了未知积分：${node.point}`);
  if (node.kind === "blockResponses" || node.kind === "restrictOthers") {
    for (const card of node.cards) checkCard(rules, location, card);
  }
  if (
    node.kind === "alternate" &&
    "名称" in node.requirement &&
    !Object.hasOwn(rules.cards, node.requirement.名称)
  )
    throw new Error(`${location}：未知的打出牌名：${node.requirement.名称}`);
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
  const requests: Record<string, RequestSite> = {};
  function link(
    program: string,
    root: Parameters<typeof validateProgram>[0],
    prefix: (string | number)[],
  ) {
    const card = root.时机 === "用牌";
    let version: string | undefined;
    if (typeof root.时机 === "object" && root.时机.事件 === "失去积分") {
      if (!Object.hasOwn(rules.points, root.时机.名称))
        throw new Error(`${program}：未知积分：${root.时机.名称}`);
      if (!Object.hasOwn(skills, root.时机.曾发动))
        throw new Error(`${program}：未知技能：${root.时机.曾发动}`);
    }
    validateProgram(
      root,
      (message) => {
        throw new Error(`${program}：${message}`);
      },
      prefix,
      (node, path, slots) => {
        checkReference(node, rules, `${program}.${path.join(".")}`);
        if (
          node.kind === "if" &&
          node.test.kind === "activated" &&
          !Object.hasOwn(skills, node.test.skill)
        )
          throw new Error(
            `${program}.${path.join(".")}：未知技能：${node.test.skill}`,
          );
        if (node.kind !== "alternate") return;
        const position = JSON.stringify([card, program, ...path]);
        node.position = position;
        version ??= revision(root);
        requests[position] = {
          version,
          program,
          card,
          op: node,
          slots: Array.from(
            slots,
            ([name, kind]) => [name, slotKind(kind)] as const,
          ),
        };
      },
    );
  }
  for (const [name, skill] of Object.entries(skills)) {
    const template = skill.program ?? skill.template;
    for (const [i, query] of (template.修正 ?? []).entries()) {
      for (const [j, term] of query.条件.entries()) {
        const path = `${name}.修正.${i}.条件.${j}`;
        if (term.kind === "names")
          for (const card of term.names) checkCard(rules, path, card);
        if (term.kind === "response") checkCard(rules, path, term.name);
      }
    }
    if (skill.program) {
      if (skill.program.条件)
        checkPredicate(skill.program.条件, rules, `${name}.条件`);
      link(name, skill.program, []);
    } else if (skill.template) {
      for (const conversion of skill.template.当作手牌 ?? []) {
        const each = conversion.要求?.每张;
        if (each && "名称" in each) checkCard(rules, name, each.名称);
        if (!Object.hasOwn(rules.cards, conversion.当作))
          throw new Error(`未知的转化牌：${conversion.当作}`);
      }
    }
    for (const [index, entry] of (template.响应 ?? []).entries())
      link(name, entry, ["响应", index]);
  }
  for (const [name, character] of Object.entries(rules.characters)) {
    for (const skill of character.skills) {
      if (!Object.hasOwn(skills, skill))
        throw new Error(`${name}引用了未知技能：${skill}`);
    }
  }
  const cards = structuredClone(rules.cards);
  for (const [name, card] of Object.entries(cards)) {
    if (card.template && "费用" in card.template) {
      for (const [timing, action] of [
        card.template.使用,
        card.template.打出,
      ].entries()) {
        if (!action) continue;
        for (const [index, op] of action.效果.flatMap(branches).entries()) {
          if (op.kind === "firstTarget") {
            op.body = instruction.parse(op.body);
            link(name, { 时机: "用牌", 效果: op.body }, [
              timing === 0 ? "使用" : "打出",
              index,
            ]);
          } else if (op.kind === "bindActor") {
            for (const step of op.body) checkReference(step, rules, name);
          } else if (op.kind === "status") checkReference(op, rules, name);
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
  return structuredClone({ ...rules, skills, cards, requests });
}
