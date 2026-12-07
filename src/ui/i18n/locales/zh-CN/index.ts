import { skillTemplates } from "../../../../../data/templates";
import { cardText, type Suit } from "../../../../content/cards";
import { characterText } from "../../../../content/characters";
import type { Element } from "../../../../content/elements";
import type { statuses } from "../../../../content/statuses";
import type { Phase, Result } from "../../../../engine/types";
import messages from "./messages.json";
import rules from "./rules.json";
import ui from "./ui.json";

type NamedContent = { name: string; description: string };
interface GameLocale {
  characters: Record<string, { name: string }>;
  cards: Record<string, NamedContent>;
  skills: Record<string, NamedContent>;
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
  cards: cardText,
  characters: characterText,
  skills: Object.fromEntries(
    Array.from(skillTemplates, ([name, template]) => [
      name,
      { name, description: template.描述 },
    ]),
  ),
  messages,
  ui,
} satisfies GameLocale;
