import { duelSchedule, integer } from "./duel-schedule.ts";
import {
  evaluationOptions,
  opponentMode,
  opponentOption,
  progressMode,
} from "./evaluation-options.ts";

const options = {
  opponent: opponentOption,
  character: ["琴,迪卢克", "角色（逗号分隔）"],
  seed: ["100", "起始种子"],
  games: ["100", "总局数", "须为角色数 × 2 的整数倍"],

  iterations: ["12", "每次搜索迭代次数"],
  depth: ["5", "搜索深度"],
  "win-rate": ["0.75", "目标胜率（0～1）"],

  "timeout-seconds": ["3600", "整轮时限（秒）"],
  "max-decisions": ["20000", "单局决策上限"],

  progress: ["game", "进度频率", "game、round、decision"],
  output: ["test-results/mcts", "结果根目录"],
  details: [false, "附加逐局明细"],
} as const;

export function mctsOptions(args: string[], env: NodeJS.ProcessEnv) {
  const values = evaluationOptions("MCTS", args, env, options);
  if (!values) return;
  const progress = progressMode(values.progress);
  const opponent = opponentMode(values.opponent);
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
