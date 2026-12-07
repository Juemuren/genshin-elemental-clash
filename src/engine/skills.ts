import type { SkillTemplate } from "../../data/dsl";
import type { Rulebook } from "./rules";

export function registerSkills(
  rules: Rulebook,
  templates: Iterable<SkillTemplate>,
): Rulebook {
  const skills = { ...rules.skills };
  for (const template of templates) {
    const name = template.名称;
    if (Object.hasOwn(skills, name)) throw new Error(`重复的技能名称：${name}`);
    Object.defineProperty(skills, name, {
      enumerable: true,
      value: { template, limited: template.类型 === "限定技" },
    });
  }
  for (const [name, character] of Object.entries(rules.characters)) {
    for (const skill of character.skills) {
      if (!Object.hasOwn(skills, skill))
        throw new Error(`${name}引用了未知技能：${skill}`);
    }
  }
  for (const [name, card] of Object.entries(rules.cards)) {
    if (card.template?.类型 !== "装备牌") continue;
    for (const skill of card.template.技能) {
      if (!Object.hasOwn(skills, skill))
        throw new Error(`${name}引用了未知技能：${skill}`);
    }
  }
  return { ...rules, skills };
}
