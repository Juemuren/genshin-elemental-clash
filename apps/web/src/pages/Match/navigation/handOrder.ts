import { order } from "@gec/data/order";
import { isKnownCard, type PreviewCard } from "@gec/engine/types";

const names = Object.values(order.手牌).flatMap((type) =>
  Object.values(type).flat(),
);
const ranks = new Map<string, number>(names.map((name, i) => [name, i]));

export function archiveOrder(cards: readonly PreviewCard[]) {
  // createDeck 在洗牌前按实例顺序分配 id。同名牌不受此前手动调序影响。
  const sorted = cards
    .filter(isKnownCard)
    .sort(
      (a, b) =>
        (ranks.get(a.kind) ?? names.length) -
          (ranks.get(b.kind) ?? names.length) || a.id - b.id,
    );
  let index = 0;
  return cards.map((card) =>
    isKnownCard(card) ? (sorted[index++]?.id ?? card.id) : card.id,
  );
}

export function swapCards(ids: readonly number[], from: number, to: number) {
  return ids.map((id) => {
    if (id === from) return to;
    if (id === to) return from;
    return id;
  });
}
