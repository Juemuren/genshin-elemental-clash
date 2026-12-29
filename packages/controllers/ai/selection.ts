import { cardEffects } from "@gec/content/action-effects";
import { isKnownCard, requireAt, type Selection } from "@gec/engine/types";
import type { DecisionRequest } from "../types";
import { retention } from "./position";

// 只使用本人可见牌面。暗牌保持请求顺序，编号不作为牌面或价值的线索。
export function selectionOrder(input: DecisionRequest) {
  const { player } = input.state;
  const visible = [
    ...player.hand,
    ...Object.values(player.fighter.piles).flat(),
  ];
  const effects = new Map(
    visible
      .filter(isKnownCard)
      .map((card) => [card.id, cardEffects(card.kind)]),
  );
  const unknown = cardEffects("");
  return (id: number) => {
    const effect = effects.get(id) ?? unknown;
    return {
      effect,
      cost: retention(effect, player.fighter.hp),
      response: !!(
        effect.reduction ||
        effect.cancelTarget ||
        effect.selfRescue
      ),
    };
  };
}

// 按索引递增枚举，组合数再大也只生成调用方需要的前几组。
function* combinations(cards: number[], count: number) {
  const indices = Array.from({ length: count }, (_, i) => i);
  for (;;) {
    yield indices.map((index) => requireAt(cards, index, "选牌候选"));
    let i = count - 1;
    while (
      i >= 0 &&
      requireAt(indices, i, "选牌位置") === cards.length - count + i
    )
      i--;
    if (i < 0) return;
    const start = requireAt(indices, i, "选牌位置") + 1;
    for (let j = i; j < count; j++) indices[j] = start + j - i;
  }
}

export function selectionGroups(
  selection: Selection,
  order: ReturnType<typeof selectionOrder>,
) {
  const { cards, count, distribution } = selection;
  const groups = new Map<string, number[]>();
  const limit = 8;
  function add(ids: number[]) {
    if (groups.size >= limit) return;
    const key = distribution ? ids : ids.toSorted((a, b) => a - b);
    const id = key.join(",");
    if (!groups.has(id)) groups.set(id, ids);
  }
  add(cards.slice(0, count));
  if (!count || count > cards.length) return groups.values();
  if (distribution) {
    // 分组时只能交换同一栏的顺序；自由分配时允许跨栏。
    const widths = distribution.groupBy
      ? distribution.lanes.map((lane) => lane.count)
      : [cards.length];
    let start = 0;
    for (const width of widths) {
      for (let i = start + 1; i < start + width && groups.size < limit; i++) {
        const next = cards.slice();
        next[start] = requireAt(cards, i, "分配牌");
        next[i] = requireAt(cards, start, "分配牌");
        add(next.slice(0, count));
      }
      start += width;
    }
  } else if (count < cards.length) {
    const ranked = cards.toSorted((a, b) => order(a).cost - order(b).cost);
    add(ranked.slice(0, count));
    for (const response of [true, false]) {
      const first = ranked.find((id) => order(id).response === response);
      if (first !== undefined)
        add([
          first,
          ...ranked.filter((id) => id !== first).slice(0, count - 1),
        ]);
    }
    for (const group of combinations(ranked, count)) {
      add(group);
      if (groups.size >= limit) break;
    }
  }
  return groups.values();
}
