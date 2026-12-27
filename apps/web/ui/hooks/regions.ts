export type Position<T> = { id: T; index: number };

export function locate<T>(items: readonly T[], position?: Position<T>) {
  const found = position ? items.indexOf(position.id) : -1;
  const index =
    found < 0 ? Math.min(position?.index ?? 0, items.length - 1) : found;
  return { id: items[index], index, stale: !!position && found < 0 };
}

export function adjacent<T>(
  items: readonly T[],
  current: T | undefined,
  step: number,
) {
  if (!items.length) return;
  const index = current === undefined ? -1 : items.indexOf(current);
  if (index < 0) return step < 0 ? items.at(-1) : items[0];
  return items[(((index + step) % items.length) + items.length) % items.length];
}

export function insertCard(ids: readonly number[], id: number, index: number) {
  if (!ids.includes(id) || index < 0 || index >= ids.length) return [...ids];
  const next = ids.filter((value) => value !== id);
  next.splice(index, 0, id);
  return next;
}

// 区域声明按导航顺序排列。动态区域（如每一条存档）沿用页面给出的顺序，位于页头之前。
const plans: Record<string, readonly string[]> = {
  home: ["menu"],
  lobby: ["modes", "content", "setup", "seats", "start"],
  records: ["filters"],
  lanEntry: ["menu"],
  lan: ["connection", "modes", "setup", "seats", "content", "actions", "start"],
  picker: ["filters", "description", "assignment", "instructions"],
  match: [
    "perspective",
    "information",
    "events",
    "equipment",
    "piles",
    "generals",
    "status",
    "skills",
    "room",
  ],
  distribution: ["distribution", "instructions", "information", "events"],
  playback: ["header"],
  result: ["header", "information", "events"],
  dialog: ["content", "tabs", "preferences", "keys", "edit", "text"],
};
export function orderedRegions<
  T extends { name: string; items: readonly unknown[] },
>(scene: string, groups: readonly T[]) {
  const plan = plans[scene] ?? [];
  function order(name: string) {
    const index = plan.indexOf(name);
    if (index >= 0) return index;
    return name === "header" ? plan.length + 1 : plan.length;
  }
  return groups
    .filter((group) => group.items.length)
    .sort((a, b) => order(a.name) - order(b.name));
}

type Edge = "next" | "prev";
type Destination<T> =
  | { kind: "region"; group: T; exit?: Edge }
  | { kind: "scene"; advance: boolean };

// 业务场景保留自己的光标。跨过边界后沿原方向绕回才推进光标，折返或取消则恢复原对象。
export function switchRegion<T extends { name: string }>(
  groups: readonly T[],
  current: T | undefined,
  key: Edge | "back",
  custom: boolean,
  exit?: Edge,
): Destination<T> {
  if (key === "back") return { kind: "scene", advance: false };
  const step = key === "next" ? 1 : -1;
  const group = adjacent(groups, custom && !exit ? undefined : current, step);
  if (!group) return { kind: "scene", advance: true };
  if (custom && exit && group === (step > 0 ? groups[0] : groups.at(-1)))
    return { kind: "scene", advance: key === exit };
  return { kind: "region", group, exit: custom ? (exit ?? key) : undefined };
}
