import { modeTemplates } from "@gec/data/modes";
import type { 已分配座位, 模式定义, 模式开局 } from "@gec/dsl/types/modes";
import { shuffle } from "@gec/engine/core";
import { requireAt } from "@gec/engine/types";
import { characterInfo, characters } from "./characters";

export { deckSize } from "./cards";

export function simulationDivision(mode: string) {
  const division = modeTemplates.get(mode)?.阵营.划分;
  if (!division || "按关卡" in division) return;
  if (
    "座次" in division ||
    "身份表" in division ||
    "同势力为同阵营" in division
  )
    return division;
  return division satisfies never;
}

const visionRoster = Object.keys(characters).filter(
  (name) => characterInfo(name).template.势力 === "原神",
);
const godRoster = Object.keys(characters).filter((name) =>
  ["神明", "愚人"].includes(characterInfo(name).template.子势力),
);
const devices = Object.keys(characters).filter(
  (name) => characterInfo(name).template.子势力 === "机关",
);

export function characterPool(
  pool: Extract<模式定义["开始"]["选角"][number], { 牌池: string }>["牌池"],
): readonly string[] {
  switch (pool) {
    case "原神":
      return visionRoster;
    case "神明或愚人":
      return godRoster;
    case "机关":
      return devices;
    case "非机关角色":
      return Object.keys(characters).filter((name) => !devices.includes(name));
    case "所有角色":
      return Object.keys(characters);
    default:
      return pool satisfies never;
  }
}

export function deputiesFor(character: string, pool: readonly string[]) {
  return pool.filter(
    (name) =>
      name !== character &&
      characterInfo(name).template.子势力 ===
        characters[character]?.template.子势力,
  );
}

type GeneralChoice = Pick<已分配座位, "character" | "deputy">;

export const availableFactions = [
  ...new Set(
    visionRoster
      .filter((name) => deputiesFor(name, visionRoster).length > 0)
      .map((name) => characterInfo(name).template.子势力),
  ),
];

export type Seating = { shuffleSeed?: number; lordSeed?: number };
export function draftLocalMatch(
  mode: 模式定义,
  count: number,
  group: number | undefined,
  seed: number,
  factions: readonly string[] = availableFactions.slice(0, mode.开始.势力数),
  seating: Seating = {},
) {
  const limit = mode.开始.势力数;
  if (
    limit &&
    (factions.length !== Math.min(limit, availableFactions.length) ||
      new Set(factions).size !== factions.length ||
      factions.some((faction) => !availableFactions.includes(faction)))
  )
    throw new Error("本局势力选择无效");
  const rng = { seed };
  const division = mode.阵营.划分;
  const groups = mode.阵营.控制分配?.[count];
  const distribution =
    "身份表" in division ? division.身份表[count] : undefined;
  if ("身份表" in division && !distribution)
    throw new Error("缺少对应人数的身份表");
  const roles = distribution
    ? Object.entries(distribution).flatMap(([role, amount]) =>
        role === mode.开始.一号位 ? [] : Array<string>(amount).fill(role),
      )
    : [];
  shuffle(rng, roles);
  // 先把身份绑定到大厅玩家，再排座。主公只决定编号起点。
  const players = Array.from({ length: count }, (_, i) => i);
  const lord =
    "身份表" in division
      ? Math.floor(((seating.lordSeed ?? seed) / 2 ** 32) * count)
      : undefined;
  if (lord !== undefined) roles.splice(lord, 0, mode.开始.一号位);
  if (seating.shuffleSeed !== undefined)
    shuffle({ seed: seating.shuffleSeed }, players);
  if (lord !== undefined)
    players.push(...players.splice(0, players.indexOf(lord)));
  const seatCount = groups && "座次" in division ? division.座次.length : count;
  const sharedPool = [...visionRoster];
  shuffle(rng, sharedPool);
  const seats = Array.from({ length: seatCount }, (_, index) => {
    const position = groups
      ? groups.findIndex((seats) => seats.includes(index + 1))
      : index;
    const player = requireAt(players, position, "大厅玩家");
    const role = roles[player];
    const side = "座次" in division ? division.座次[index] : role;
    const selection =
      mode.开始.选角.find(
        (rule) =>
          !("固定角色" in rule) &&
          (rule.适用 === side || rule.适用 === undefined),
      ) ??
      mode.开始.选角.find(
        (rule) => !("固定角色" in rule) && rule.适用 === "其余玩家",
      );
    if (!selection || "固定角色" in selection) throw new Error("缺少选角规则");
    const pool = characterPool(selection.牌池).filter(
      (name) =>
        !limit || factions.includes(characterInfo(name).template.子势力),
    );
    shuffle(rng, pool);
    return {
      role,
      label: mode.阵营.座位身份?.[index] ?? side,
      player,
      local: player === group,
      pool: selection.共享候选 ? sharedPool.slice(0, selection.候选数) : pool,
      limit: selection.候选数,
      paired: Boolean(selection.同势力),
    };
  });

  function options(index: number, used: ReadonlySet<string>) {
    const { pool, limit, paired } = requireAt(seats, index, "选角座位");
    const unused = pool.filter((name) => !used.has(name));
    const available = (
      paired
        ? unused.some((name) => deputiesFor(name, unused).length)
        : unused.length
    )
      ? unused
      : pool;
    const candidates = available.slice(0, limit ?? available.length);
    if (
      paired &&
      !candidates.some((name) => deputiesFor(name, candidates).length)
    ) {
      const main = available.find(
        (name) => deputiesFor(name, available).length,
      );
      if (main) {
        const deputy = requireAt(deputiesFor(main, available), 0, "副将候选");
        const rest = candidates.filter(
          (name) => name !== main && name !== deputy,
        );
        return [main, deputy, ...rest.slice(0, candidates.length - 2)];
      }
    }
    return candidates;
  }

  function finish(picks: readonly GeneralChoice[]): 模式开局 {
    const used = new Set(
      picks.flatMap(({ character, deputy }) =>
        deputy ? [character, deputy] : [character],
      ),
    );
    let nextLocal = 0;
    return {
      玩家人数: count,
      座位: seats.map(({ local, role, paired }, index) => {
        if (local)
          return { ...requireAt(picks, nextLocal++, "本地选角"), local, role };
        const candidates = options(index, used);
        const character = paired
          ? candidates.find((name) => deputiesFor(name, candidates).length)
          : candidates[0];
        if (!character) throw new Error("没有可用角色");
        const deputy = paired
          ? deputiesFor(character, candidates)[0]
          : undefined;
        used.add(character);
        if (deputy) used.add(deputy);
        return { character, deputy, local, role };
      }),
    };
  }

  return { mode: mode.名称, seats, options, finish };
}

export type LocalMatchDraft = ReturnType<typeof draftLocalMatch>;
