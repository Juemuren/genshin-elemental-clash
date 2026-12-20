import { cardTemplates, skillTemplates } from "@gec/data/templates";

function lookup<T>(templates: ReadonlyMap<string, T>) {
  return (name: string) => {
    const template = templates.get(name);
    if (!template) throw new Error(`缺少模板：${name}`);
    return template;
  };
}
export const card = lookup(cardTemplates);
export const skill = lookup(skillTemplates);

export function program(name: string) {
  const template = skill(name);
  if (!("时机" in template)) throw new Error(`缺少技能程序：${name}`);
  return template;
}
export function equipment(name: string) {
  const template = card(name);
  if (template.类型 !== "装备牌") throw new Error(`不是装备牌：${name}`);
  return template;
}
