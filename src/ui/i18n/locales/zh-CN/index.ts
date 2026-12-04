import type { CardKind, Suit } from "../../../../content/cards";
import type { CharacterId } from "../../../../content/characters";
import type { Element } from "../../../../content/elements";
import type { skillCatalog } from "../../../../content/skills";
import type { statuses } from "../../../../content/statuses";
import type { Phase, Result } from "../../../../engine/types";
import cards from "./cards.json";
import characters from "./characters.json";
import messages from "./messages.json";
import rules from "./rules.json";
import skills from "./skills.json";
import ui from "./ui.json";

type NamedContent = { name: string; description: string };
interface GameLocale {
  characters: Record<CharacterId, { name: string }>;
  cards: Record<CardKind, NamedContent>;
  skills: Record<keyof typeof skillCatalog, NamedContent>;
  elements: Record<Element, string>;
  phases: Record<Phase, string>;
  results: Record<Result, string>;
  statuses: Record<keyof typeof statuses, string>;
  suits: Record<Suit, string>;
  ui: Record<string, string>;
  messages: Record<string, string>;
}

export const zhCN = {
  ...rules,
  cards,
  characters,
  skills,
  messages,
  ui,
} satisfies GameLocale;
