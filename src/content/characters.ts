import type { CharacterRule } from "../engine/rules";
import type { Element } from "./elements";
import type { skillCatalog } from "./skills";

interface Character extends CharacterRule {
  element: Element;
  skills: readonly (keyof typeof skillCatalog)[];
}

export const characters = {
  diluc: {
    hp: 6,
    ap: 6,
    element: "pyro",
    skills: ["reverseFlame", "dawn"],
  },
  jean: {
    hp: 5,
    ap: 5,
    element: "ameno",
    skills: ["courtesy", "windflower", "dandelion"],
  },
  mona: {
    hp: 4,
    ap: 5,
    element: "hydro",
    skills: ["oracle", "mirror", "stargaze"],
  },
  keqing: {
    hp: 5,
    ap: 5,
    element: "electro",
    skills: ["shift", "jade", "cloud"],
  },
  qiqi: {
    hp: 5,
    ap: 5,
    element: "hydro",
    skills: ["zombie", "ice"],
  },
  dummy: {
    hp: 100,
    ap: 0,
    element: "dendro",
    skills: ["restrain", "disarm"],
  },
} satisfies Record<string, Character>;

export type CharacterId = keyof typeof characters;
export const characterInfo = (id: string) => characters[id as CharacterId];
export const characterSkills = (id: string) => characterInfo(id).skills;
export type PlayerCharacter = Exclude<CharacterId, "dummy">;
export const playable = ["diluc", "jean", "mona", "keqing", "qiqi"] as const;
