import type { Card } from "@gec/engine/types";
import type { TFunction } from "i18next";
import { text } from "../../shared/i18n/translator";
import { suitAppearance } from "../presentation/suit-appearance";
import type { zhCN } from "./locales/zh-CN";
export type EntityGroup = Exclude<keyof typeof zhCN, "ui" | "messages">;
export function entity(
  t: TFunction,
  group: EntityGroup,
  id: string,
  field?: "name" | "description",
) {
  const key = [group, id, field].filter(Boolean).join(".");
  return t(key, { defaultValue: id });
}

export function cardFace(t: TFunction, card: Card, compact = false) {
  return text(t, compact ? "card.face.compact.label" : "card.face.label", {
    suit: suitAppearance(card.suit).symbol,
    rank: entity(t, "ranks", String(card.rank)),
  });
}

export const botLabels = {
  idleBot: "setup.bot.idle.name",
  basicBot: "setup.bot.basic.name",
  llmBot: "setup.bot.llm.name",
  mctsBot: "setup.bot.mcts.name",
} as const;

export const referenceLabels = {
  rules: {
    title: "reference.rules.title",
    open: "navigation.openRules.action",
  },
  archives: {
    title: "reference.archives.title",
    open: "navigation.openArchives.action",
  },
} as const;
