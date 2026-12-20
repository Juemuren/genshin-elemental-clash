import type { CardTemplate, Zone } from "../dsl";

export interface CardInstance {
  id: string;
  template: CardTemplate;
  suit: CardTemplate["变体"][number]["花色"];
  rank: CardTemplate["变体"][number]["点数"];
  zone: Zone;
  face: "正面" | "背面";
  ownerId?: string;
}

export function loadCards(templates: Iterable<CardTemplate>): CardInstance[] {
  return Array.from(templates).flatMap((template) =>
    template.变体.map(({ 花色: suit, 点数: rank }, index) => ({
      id: `${template.名称}-${index + 1}`,
      template,
      suit,
      rank,
      zone: "牌堆",
      face: "背面",
    })),
  );
}
