import type { TFunction } from "i18next";
import type { Card } from "../../engine/types";
import { suitAppearance } from "../presentation/suit-appearance";
import type { zhCN } from "./locales/zh-CN";

export type InterpolationValues = Record<string, string | number>;
export type UiKey = keyof typeof zhCN.ui;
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
  return copy(t, compact ? "compactFace" : "cardFace", {
    suit: suitAppearance(card.suit).symbol,
    rank: entity(t, "ranks", String(card.rank)),
  });
}
