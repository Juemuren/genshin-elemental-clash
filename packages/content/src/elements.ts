import { pointTemplates } from "@gec/data/templates/points";
import {
  type ReactionTemplate,
  reactionTemplates,
} from "@gec/data/templates/reactions";
import { statusTemplates } from "@gec/data/templates/statuses";
import type { ElementName } from "@gec/dsl";
import { 元素 } from "@gec/dsl/domain";
import { elementCodes } from "@gec/dsl/encoding";
import {
  type ReactionInstruction,
  type ReactionRule,
  reactionAt,
} from "@gec/dsl/language/elements";
import type { ReactionElement } from "@gec/dsl/schemas/reactions";

export const elements = Object.values(elementCodes);
export type Element = (typeof elements)[number];

function compile(
  template: ReactionTemplate,
  previous: ElementName,
  incoming: ElementName,
): ReactionInstruction[] {
  const effect = template.效果;
  function elementOf(value: ReactionElement) {
    if (value === "新附着元素") return elementCodes[incoming];
    if (value === "原附着元素") return elementCodes[previous];
    if (typeof value === "string") return elementCodes[value];
    if (previous !== value.除去 && incoming !== value.除去)
      throw new Error(`${template.名称}的元素组合不包含${value.除去}`);
    return elementCodes[previous === value.除去 ? incoming : previous];
  }
  if ("伤害" in effect)
    return [
      {
        kind: "damage",
        count: effect.伤害.点数,
        element: elementOf(effect.伤害.元素),
        pool: effect.范围 ? "distanceOne" : "self",
      },
    ];
  if ("附着元素" in effect)
    return [
      {
        kind: "attach",
        element: elementOf(effect.附着元素),
        pool: "distanceOne",
      },
    ];
  if ("进入状态" in effect) {
    const status = statusTemplates[effect.进入状态];
    if (!status || status.进入救援时触发)
      throw new Error(`${template.名称}不能直接进入${effect.进入状态}`);
    const steps: ReactionInstruction[] = [];
    if (effect.保留元素)
      steps.push({ kind: "retain", element: elementOf(effect.保留元素) });
    steps.push({ kind: "status", name: status.名称 });
    return steps;
  }
  if ("获得积分" in effect) {
    const { 名称, 数量 } = effect.获得积分;
    if (!Object.hasOwn(pointTemplates, 名称))
      throw new Error(`${template.名称}引用未知积分：${名称}`);
    return [{ kind: "gainPoints", point: 名称, count: 数量 }];
  }
  return effect.失去全部.map((resource) => ({ kind: "loseAll", resource }));
}
export function loadReactions(templates: Iterable<ReactionTemplate>) {
  const rules: Record<string, Record<string, ReactionRule>> = {};
  for (const template of templates) {
    const bonus: Record<string, number> = {};
    for (const name of 元素) {
      const amount = template.增伤?.[name];
      if (amount === undefined) continue;
      if (!template.元素组合.some((pair) => pair.includes(name)))
        throw new Error(`${template.名称}的增伤元素${name}不在元素组合中`);
      bonus[elementCodes[name]] = amount;
    }
    for (const pair of template.元素组合) {
      const [a, b] = pair;
      const conflict = reactionAt(rules, elementCodes[a], elementCodes[b]);
      if (conflict)
        throw new Error(
          `元素组合重复：${pair.join("+")}（${conflict.name}、${template.名称}）`,
        );
      for (const [previous, incoming] of [
        [a, b],
        [b, a],
      ] as const) {
        const key = elementCodes[previous];
        rules[key] ??= {};
        const row = rules[key];
        row[elementCodes[incoming]] = {
          name: template.名称,
          bonus,
          steps: compile(template, previous, incoming),
        };
      }
    }
  }
  return rules;
}
export const reactions = loadReactions(Object.values(reactionTemplates));
export const reactionFor = (previous: Element, incoming: Element) =>
  reactionAt(reactions, previous, incoming)?.name;
