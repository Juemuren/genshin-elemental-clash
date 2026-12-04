import * as z from "zod";
import { elements } from "./elements";
import { loadContent } from "./load-content";
import { skillIdByName } from "./skills";

const characterDefinition = z.object({
  id: z.string().min(1),
  order: z.number().int().optional(),
  hp: z.number().int().positive(),
  ap: z.number().int().nonnegative(),
  element: z.enum(elements),
  skills: z.array(z.string()),
  playable: z.boolean().default(true),
});

const definitions = loadContent(
  import.meta.glob("./characters/*.json", { eager: true, import: "default" }),
  characterDefinition,
);

export const characterText = Object.fromEntries(
  definitions.map(({ id, name }) => [id, { name }]),
);

export const characters = Object.fromEntries(
  definitions.map(({ id, name, hp, ap, element, skills }) => [
    id,
    {
      hp,
      ap,
      element,
      skills: skills.map((skill) => {
        const skillId = skillIdByName.get(skill);
        if (skillId === undefined)
          throw new Error(`${name}引用了未知技能：${skill}`);
        return skillId;
      }),
    },
  ]),
);

export const characterInfo = (id: string) => characters[id];
export const characterSkills = (id: string) => characterInfo(id).skills;

export const playable = definitions
  .filter((character) => character.playable)
  .map((character) => character.id);
export type PlayerCharacter = (typeof playable)[number];
