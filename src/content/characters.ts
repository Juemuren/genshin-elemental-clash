import { elementCodes } from "../../data/encoding";
import { characterTemplates } from "../../data/templates";
import { loadCharacters } from "../../data/types/characters";

const trainingRoster = {
  diluc: "迪卢克",
  jean: "琴",
  mona: "莫娜",
  keqing: "刻晴",
  qiqi: "七七",
  dummy: "木桩",
};
const ids = new Map(
  Object.entries(trainingRoster).map(([id, name]) => [name, id]),
);
const definitions = loadCharacters(characterTemplates.values());

export const characterText = Object.fromEntries(
  definitions.map(({ template }) => [
    ids.get(template.名称) ?? template.名称,
    { name: template.名称 },
  ]),
);
export const characters = Object.fromEntries(
  definitions.map(({ template, hp, ap, element }) => [
    ids.get(template.名称) ?? template.名称,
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
export const playable = [
  ...Object.keys(trainingRoster).filter((id) => id !== "dummy"),
  ...definitions
    .filter(({ template }) => !ids.has(template.名称))
    .map(({ template }) => template.名称),
];
export type PlayerCharacter = (typeof playable)[number];
