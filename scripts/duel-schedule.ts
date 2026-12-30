export function duelSchedule({
  character,
  games,
  seed,
}: {
  character: string;
  games: number | undefined;
  seed: number;
}) {
  const characters = character.split(/[,，]/).map((name) => name.trim());
  if (characters.includes("") || new Set(characters).size !== characters.length)
    throw new Error("--character 不能包含空名称或重复角色");
  const group = characters.length * 2;
  const totalGames = games ?? group;
  if (totalGames % group)
    throw new Error(`轮换座位要求 --games 是 ${group} 的倍数`);
  const seedCount = totalGames / group;
  if (seed + seedCount > 2 ** 32)
    throw new Error("种子超出 32 位无符号整数范围");
  return { characters, totalGames, seed, seedCount };
}
