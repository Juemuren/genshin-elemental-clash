import { skillTemplates } from "../../../../../data/templates";
import { pointTemplates } from "../../../../../data/templates/points";
import { reactionTemplates } from "../../../../../data/templates/reactions";
import { statusTemplates } from "../../../../../data/templates/statuses";
import { cardText } from "../../../../content/cards";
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
  reactions: Record<string, NamedContent>;
  points: Record<string, NamedContent>;
  phases: Record<Phase, string>;
  results: Record<Result, string>;
  statuses: Record<keyof typeof statuses, NamedContent>;
  ui: Record<string, Record<string, string>>;
  messages: Record<string, string>;
}

function ruleText(
  templates: Record<string, { 名称: string; 描述: string }>,
): Record<string, NamedContent> {
  return Object.fromEntries(
    Object.entries(templates).map(([id, template]) => [
      id,
      { name: template.名称, description: template.描述 },
    ]),
  );
}

export const zhCN = {
  ...rules,
  statuses: ruleText(statusTemplates),
  reactions: ruleText(reactionTemplates),
  points: ruleText(pointTemplates),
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
