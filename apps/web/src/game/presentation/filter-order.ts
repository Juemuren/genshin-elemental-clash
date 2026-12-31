import type { CardTemplate, CharacterTemplate } from "@gec/dsl";

export const factionOrder = {
  原神: ["璃月", "蒙德", "稻妻"],
  魔神: ["愚人", "魔兽", "深渊", "神明", "机关"],
} as const satisfies Record<
  CharacterTemplate["势力"],
  readonly CharacterTemplate["子势力"][]
>;

export const cardTypeOrder = {
  锦囊牌: ["即时锦囊牌", "延时锦囊牌"],
  装备牌: ["翅膀牌", "防具牌", "宝物牌", "武器牌"],
  基本牌: ["攻击牌", "恢复牌", "防御牌"],
} as const satisfies Record<
  CardTemplate["类型"],
  readonly CardTemplate["子类型"][]
>;

function ordered<T extends string>(
  values: Iterable<T>,
  order: readonly string[],
) {
  function rank(value: T) {
    const index = order.indexOf(value);
    return index < 0 ? order.length : index;
  }
  return [...values].sort((a, b) => rank(a) - rank(b));
}

export function groupedOptions<T extends string>(
  order: Readonly<Record<string, readonly string[]>>,
  pairs: readonly (readonly [T, T])[],
  label: (key: T) => string,
) {
  const groups = new Map<T, Set<T>>();
  for (const [parent, child] of pairs) {
    const children = groups.get(parent) ?? new Set<T>();
    children.add(child);
    groups.set(parent, children);
  }
  return ordered(groups.keys(), Object.keys(order)).flatMap((parent) => [
    [parent, label(parent)] as const,
    ...ordered(
      groups.get(parent) ?? [],
      Object.hasOwn(order, parent) ? (order[parent] ?? []) : [],
    ).map((child) => [child, label(child), parent] as const),
  ]);
}
