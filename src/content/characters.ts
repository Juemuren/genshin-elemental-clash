import { elementCodes } from "../../data/encoding";
import { characterTemplates } from "../../data/templates";
import { loadCharacters } from "../../data/types/characters";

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
export const characterInfo = (id: string) => characters[id];
export const characterSkills = (id: string) => characterInfo(id).skills;
