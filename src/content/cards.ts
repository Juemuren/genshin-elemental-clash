import { 点数 } from "../../data/dsl";
import { suitCodes } from "../../data/encoding";
import { cardTemplates } from "../../data/templates";
import { loadCards } from "../../data/types/cards";
import type { CardRule } from "../engine/rules";
import type { Card } from "../engine/types";

export type Suit = (typeof suitCodes)[keyof typeof suitCodes];
export type { Card } from "../engine/types";
export const cardText = Object.fromEntries(
  Array.from(cardTemplates, ([name, template]) => [
    name,
    {
      name,
      description:
        "费用" in template
          ? [
              template.打出?.描述 && `·打出：${template.打出.描述}`,
              template.使用 &&
                (template.打出?.描述
                  ? `·使用：${template.使用.描述}`
                  : template.使用.描述),
            ]
              .filter(Boolean)
              .join("\n")
          : "",
    },
  ]),
);
export const cards = Object.fromEntries(
  Array.from(cardTemplates, ([name, template]) => [
    name,
    { template } satisfies CardRule,
  ]),
);

const instances = loadCards(cardTemplates.values());
export function createDeck(): Card[] {
  return instances.map((card, index) => ({
    id: index + 1,
    instanceId: card.id,
    kind: card.template.名称,
    suit: suitCodes[card.suit],
    rank: 点数.indexOf(card.rank) + 1,
  }));
}
