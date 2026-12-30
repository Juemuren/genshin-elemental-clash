import { duelSchedule } from "./duel-schedule.ts";
import {
  evaluationOptions,
  flag,
  gamesOption,
  integer,
  maxDecisionsOption,
  numeric,
  opponentOption,
  progressOption,
  seedOption,
  text,
  timeoutOption,
} from "./evaluation-options.ts";

const options = {
  opponent: opponentOption,
  character: text("角色（逗号分隔）", "琴,迪卢克"),
  seed: seedOption(100),
  games: gamesOption,
  iterations: integer("每次搜索迭代次数", 12),
  depth: integer("搜索深度", 5),
  "win-rate": numeric("目标胜率", 0.75, { min: 0, max: 1 }),
  "timeout-seconds": timeoutOption,
  "max-decisions": maxDecisionsOption,
  progress: progressOption,
  output: text("结果根目录", "test-results/mcts"),
  details: flag("附加逐局明细"),
};

export function mctsOptions(args: string[], env: NodeJS.ProcessEnv) {
  const values = evaluationOptions("MCTS", args, env, options);
  if (!values) return;
  return {
    progress: values.progress,
    lightweight: values.opponent === "light",
    ...duelSchedule(values),
    targetWinRate: values["win-rate"],
    budget: { iterations: values.iterations, depth: values.depth },
    seconds: values["timeout-seconds"],
    maxDecisions: values["max-decisions"],
    output: values.output,
    details: values.details,
  };
}
