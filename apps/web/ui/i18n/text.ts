import type { Card } from "@gec/engine/types";
import type { TFunction } from "i18next";
import { suitAppearance } from "../presentation/suit-appearance";
import type { zhCN } from "./locales/zh-CN";

export type InterpolationValues = Record<string, string | number>;
type Ui = typeof zhCN.ui;
export type UiKey = {
  [Group in keyof Ui]: `${Group}.${keyof Ui[Group] & string}`;
}[keyof Ui];
export const copy = (
  t: TFunction,
  key: UiKey,
  values: InterpolationValues = {},
) => t(`ui.${key}`, values);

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
  return copy(t, compact ? "card.compactFace" : "card.face", {
    suit: suitAppearance(card.suit).symbol,
    rank: entity(t, "ranks", String(card.rank)),
  });
}

export const botLabels = {
  advancedBot: "lobby.advancedBot",
  basicBot: "lobby.basicBot",
  idleBot: "lobby.idleBot",
  mctsBot: "lobby.mctsBot",
} as const;

export const referenceLabels = {
  rules: "menu.rules",
  archives: "menu.archives",
} as const;
