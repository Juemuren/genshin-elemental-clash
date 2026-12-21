import type { CardTemplate, CharacterTemplate, SkillTemplate } from "@gec/dsl";

export function indexTemplates<T extends { 名称: string }>(
  files: Record<string, T>,
) {
  const templates = new Map<string, T>();
  const sorted = Object.values(files).sort(({ 名称: a }, { 名称: b }) => {
    if (a < b) {
      return -1;
    }
    if (a > b) {
      return 1;
    }
    return 0;
  });
  for (const template of sorted) {
    if (templates.has(template.名称))
      throw new Error(`重复的模板名称：${template.名称}`);
    templates.set(template.名称, template);
  }
  return templates;
}

export const cardTemplates = indexTemplates(
  import.meta.glob<CardTemplate>("./templates/cards/**/*.ts", {
    eager: true,
    import: "default",
  }),
);
export const skillTemplates = indexTemplates(
  import.meta.glob<SkillTemplate>("./templates/skills/**/*.ts", {
    eager: true,
    import: "default",
  }),
);
export const characterTemplates = indexTemplates(
  import.meta.glob<CharacterTemplate>("./templates/characters/**/*.ts", {
    eager: true,
    import: "default",
  }),
);
