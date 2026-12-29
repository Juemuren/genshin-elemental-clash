import { parseArgs } from "node:util";

const options = {
  progress: ["game", "game、round 或 decision"],
  opponent: ["basic", "basic 或 light"],
  iterations: ["12", "每次搜索迭代次数"],
  depth: ["5", "搜索深度"],
  games: ["100", "总局数，须能被角色数 × 2 整除"],
  character: ["琴,迪卢克", "角色列表，逗号分隔"],
  seed: ["100", "起始种子，按组递增"],
  "timeout-seconds": ["3600", "整轮时限（秒）"],
  "max-decisions": ["20000", "单局决策上限"],
  "win-rate": ["0.75", "目标胜率（0 到 1）"],
  output: ["test-results/duel", "结果根目录"],
} as const;

function variable(key: string) {
  return `DUEL_${key.replaceAll("-", "_").toUpperCase()}`;
}

export function duelOptions(args: string[], env: NodeJS.ProcessEnv) {
  const { values }: { values: Record<string, string | boolean | undefined> } =
    parseArgs({
      args,
      allowNegative: true,
      options: {
        ...Object.fromEntries(
          Object.keys(options).map((key) => [key, { type: "string" as const }]),
        ),
        details: { type: "boolean" },
        help: { type: "boolean", short: "h" },
      },
    });

  function flag(key: "details" | "help") {
    const raw = values[key] ?? env[variable(key)] ?? "0";
    if (typeof raw === "boolean") return raw;
    if (raw === "1" || raw === "true") return true;
    if (raw === "0" || raw === "false") return false;
    throw new Error(`${variable(key)} 只接受 1、0、true 或 false`);
  }
  if (flag("help")) {
    console.info(
      "pnpm evaluate:duel [选项]\n命令行优先于环境变量，其次使用默认值。",
    );
    for (const [key, [fallback, description]] of Object.entries(options)) {
      console.info(
        `  --${key.padEnd(17)} ${variable(key).padEnd(22)} ${description}（默认 ${fallback}）`,
      );
    }
    console.info(
      "  --[no-]details      DUEL_DETAILS           在报告中附加逐局明细（默认 0）\n  -h, --[no-]help     DUEL_HELP              显示帮助（默认 0）",
    );
    return;
  }
  function read(key: keyof typeof options) {
    const raw = String(
      values[key] ?? env[variable(key)] ?? options[key][0],
    ).trim();
    if (!raw) throw new Error(`--${key} 不能为空`);
    return raw;
  }
  const progress = read("progress");
  if (!["game", "round", "decision"].includes(progress))
    throw new Error("--progress 可选 game、round 或 decision");
  const opponent = read("opponent");
  if (opponent !== "light" && opponent !== "basic")
    throw new Error("--opponent 可选 basic 或 light");
  const schedule = duelSchedule(read("character"), read("games"), read("seed"));
  const targetWinRate = Number(read("win-rate"));
  if (!(targetWinRate >= 0 && targetWinRate <= 1))
    throw new Error("--win-rate 必须介于 0 和 1 之间");
  return {
    progress,
    lightweight: opponent === "light",
    ...schedule,
    targetWinRate,
    budget: {
      iterations: integer("iterations", read("iterations")),
      depth: integer("depth", read("depth")),
    },
    seconds: integer("timeout-seconds", read("timeout-seconds"), 1, 2147483),
    maxDecisions: integer("max-decisions", read("max-decisions")),
    output: read("output"),
    details: flag("details"),
  };
}

function integer(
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
