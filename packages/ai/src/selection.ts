import { cardEffects } from "@gec/content/action-effects";
import type { DecisionRequest } from "@gec/controllers";
import { isKnownCard, requireAt, type Selection } from "@gec/engine/types";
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
  conversion = false,
) {
  const { cards, count, distribution } = selection;
  const groups = new Map<string, number[]>();
  const limit = 8;
  function store(ids: number[]) {
    if (groups.size >= limit) return;
    const key =
      distribution || conversion ? ids : ids.toSorted((a, b) => a - b);
    const id = key.join(",");
    if (!groups.has(id)) groups.set(id, ids);
  }
  function add(ids: number[]) {
    if (!conversion || distribution || ids.length < 2) return store(ids);
    // 转化牌继承首张材料的花色和点数，其余材料按集合去重。
    for (const first of ids) {
      if (groups.size >= limit) break;
      const rest = ids.filter((id) => id !== first);
      const key = [first, ...rest.toSorted((a, b) => a - b)].join(",");
      if (!groups.has(key)) groups.set(key, [first, ...rest]);
    }
  }
  if (count < 0 || count > cards.length) return groups.values();
  add(cards.slice(0, count));
  if (!count) return groups.values();
  if (distribution) {
    // 分组时只能交换同一栏的顺序；自由分配时允许跨栏。
    const widths = distribution.groupBy
      ? distribution.lanes.map((lane) => lane.count)
      : [cards.length];
    // 按交换次数扩展已发现的排列，受同一个候选上限约束。
    for (const group of groups.values()) {
      if (groups.size >= limit) break;
      let start = 0;
      for (const width of widths) {
        for (let i = start; i < start + width && groups.size < limit; i++) {
          for (let j = i + 1; j < start + width && groups.size < limit; j++) {
            const next = group.slice();
            next[i] = requireAt(group, j, "分配牌");
            next[j] = requireAt(group, i, "分配牌");
            add(next);
          }
        }
        start += width;
      }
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
