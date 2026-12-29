import { duelSchedule, integer } from "./duel-schedule.ts";
import { evaluationOptions, progressMode } from "./evaluation-options.ts";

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
  details: [false, "在报告中附加逐局明细"],
  output: ["test-results/mcts", "结果根目录"],
} as const;

export function mctsOptions(args: string[], env: NodeJS.ProcessEnv) {
  const values = evaluationOptions("MCTS", args, env, options);
  if (!values) return;
  const progress = progressMode(values.progress);
  const opponent = values.opponent;
  if (opponent !== "light" && opponent !== "basic")
    throw new Error("--opponent 可选 basic 或 light");
  const schedule = duelSchedule(values.character, values.games, values.seed);
  const targetWinRate = Number(values["win-rate"]);
  if (!(targetWinRate >= 0 && targetWinRate <= 1))
    throw new Error("--win-rate 必须介于 0 和 1 之间");
  return {
    progress,
    lightweight: opponent === "light",
    ...schedule,
    targetWinRate,
    budget: {
      iterations: integer("iterations", values.iterations),
      depth: integer("depth", values.depth),
    },
    seconds: integer("timeout-seconds", values["timeout-seconds"], 1, 2147483),
    maxDecisions: integer("max-decisions", values["max-decisions"]),
    output: values.output,
    details: values.details,
  };
}
