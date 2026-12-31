import { cardTemplates, skillTemplates } from "@gec/data/templates";
import { type CardTemplate, 点数 } from "@gec/dsl";
import { suitCodes } from "@gec/dsl/encoding";
import { loadCards } from "@gec/dsl/types/cards";
import type { CardRule } from "@gec/engine/rules";
import type { Card } from "@gec/engine/types";

export type Suit = (typeof suitCodes)[keyof typeof suitCodes];
export type { Card } from "@gec/engine/types";

function describeCard(template: CardTemplate): string {
  if (template.类型 === "装备牌") {
    return template.技能
      .map((name) => {
        const skill = skillTemplates.get(name);
        if (!skill)
          throw new Error(`装备牌【${template.名称}】缺少技能【${name}】`);
        return `【${skill.名称}】：${skill.描述}`;
      })
      .join("\n");
  }
  if (!("费用" in template)) return "";
  return [
    template.打出?.描述 && `·打出：${template.打出.描述}`,
    template.使用 &&
      (template.打出?.描述
        ? `·使用：${template.使用.描述}`
        : template.使用.描述),
  ]
    .filter(Boolean)
    .join("\n");
}

export const cardText = Object.fromEntries(
  Array.from(cardTemplates, ([name, template]) => [
    name,
    { name, description: describeCard(template) },
  ]),
);
export const cards = Object.fromEntries(
  Array.from(cardTemplates, ([name, template]) => [
    name,
    { template } satisfies CardRule,
  ]),
);

const instances = loadCards(cardTemplates.values());
export const deckSize = instances.length;
export function createDeck(): Card[] {
  return instances.map((card, index) => ({
    id: index + 1,
    instanceId: card.id,
    kind: card.template.名称,
    suit: suitCodes[card.suit],
    rank: 点数.indexOf(card.rank) + 1,
  }));
}
