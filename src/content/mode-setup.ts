import type { 已分配座位, 模式定义, 模式开局 } from "../../data/types/modes";
import { shuffle } from "../engine/core";
import { characters } from "./characters";

export const visionRoster = Object.keys(characters).filter(
  (name) => characters[name].template.势力 === "原神",
);
export const godRoster = Object.keys(characters).filter((name) =>
  ["神明", "愚人"].includes(characters[name].template.子势力),
);

export function deputiesFor(character: string) {
  return visionRoster.filter(
    (name) =>
      name !== character &&
      characters[name].template.子势力 ===
        characters[character]?.template.子势力,
  );
}

export function prepareLocalMatch(
  mode: 模式定义,
  options: {
    count: number;
    character: string;
    deputy?: string;
    group: number;
    seed: number;
  },
): 模式开局 {
  const { count, character, deputy, group } = options;
  const rng = { seed: options.seed };
  const division = mode.阵营.划分;
  const pool = visionRoster.filter((name) => name !== character);
  shuffle(rng, pool);
  const pick = (avoid: readonly string[] = []) =>
    pool.find((name) => !avoid.includes(name)) ?? pool[0] ?? character;
  const seat = (name: string, local = false): 已分配座位 => ({
    character: name,
    local,
  });
  const order = (length: number) => {
    const positions = Array.from({ length }, (_, index) => index);
    shuffle(rng, positions);
    return positions;
  };
  const rotate = <T>(items: T[]) => {
    const start = order(items.length)[0];
    return [...items.slice(start), ...items.slice(0, start)];
  };
  if ("同势力为同阵营" in division) {
    const candidates = pool.filter((name) => deputiesFor(name).length);
    const seats: 已分配座位[] = [{ ...seat(character, true), deputy }];
    for (let index = 1; index < count; index++) {
      const main = candidates[(index - 1) % candidates.length];
      const partners = deputiesFor(main);
      seats.push({ ...seat(main), deputy: partners[index % partners.length] });
    }
    return { 座位: rotate(seats) };
  }
  if ("身份表" in division) {
    const roles = Object.entries(division.身份表[count]).flatMap(
      ([role, amount]) => Array.from({ length: amount }, () => role),
    );
    const remaining = roles.filter((role) => role !== mode.开始.一号位);
    shuffle(rng, remaining);
    const assignedRoles = [mode.开始.一号位, ...remaining];
    const local = order(count)[0];
    const seats = assignedRoles.map((role, index) => ({
      ...seat(
        index === local ? character : pool[index % pool.length],
        index === local,
      ),
      role,
    }));
    return { 座位: seats };
  }
  const groups = mode.阵营.控制分配?.[count];
  if (groups && "座次" in division) {
    const local = groups[group];
    const used: string[] = [character];
    const firstLocal = local[0];
    const seats = division.座次.map((_, index) => {
      const position = index + 1;
      const god = godRoster[0];
      const name =
        position === firstLocal ? character : index === 0 ? god : pick(used);
      used.push(name);
      return seat(name, local.includes(position));
    });
    return { 座位: seats, 玩家人数: count };
  }
  return { 座位: rotate([seat(character, true), seat(pick())]) };
}
