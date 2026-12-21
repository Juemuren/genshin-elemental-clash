import { characterTemplates } from "@gec/data/templates";
import { elementCodes } from "@gec/dsl/encoding";
import { loadCharacters } from "@gec/dsl/types/characters";

const definitions = loadCharacters(characterTemplates.values());

export const characterText = Object.fromEntries(
  definitions.map(({ template }) => [template.名称, { name: template.名称 }]),
);
export const characters = Object.fromEntries(
  definitions.map(({ template, hp, ap, element }) => [
    template.名称,
    {
      template,
      hp,
      ap,
      element: elementCodes[element],
      skills: template.技能,
    },
  ]),
);
export const characterInfo = (id: string) => {
  const info = Object.hasOwn(characters, id) ? characters[id] : undefined;
  if (!info) throw new Error(`未知角色：${id}`);
  return info;
};
export const characterSkills = (id: string) => characterInfo(id).skills;
