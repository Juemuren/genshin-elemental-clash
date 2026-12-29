export function integer(
  key: string,
  raw: string,
  min = 1,
  max = Number.MAX_SAFE_INTEGER,
) {
  const n = Number(raw);
  if (!/^\d+$/.test(raw) || n < min || n > max)
    throw new Error(`--${key} 必须是 ${min} 到 ${max} 之间的整数`);
  return n;
}

export function duelSchedule(
  character: string,
  games?: string,
  firstSeed = "100",
) {
  const characters = character.split(/[,，]/).map((name) => name.trim());
  if (characters.includes("") || new Set(characters).size !== characters.length)
    throw new Error("--character 不能包含空名称或重复角色");
  const totalGames = integer("games", games ?? String(characters.length * 2));
  const group = characters.length * 2;
  if (totalGames % group)
    throw new Error(`轮换座位要求 --games 是 ${group} 的倍数`);
  const seedCount = totalGames / group;
  const seed = integer("seed", firstSeed, 0, 0xffffffff);
  if (seed + seedCount > 2 ** 32)
    throw new Error("种子超出 32 位无符号整数范围");
  return { characters, totalGames, seed, seedCount };
}
