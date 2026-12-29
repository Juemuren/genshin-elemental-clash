import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync } from "node:fs";
import { join } from "node:path";

// 硬时限由父进程执行。Vitest 使用线程池，强制结束时不遗留独立的对局进程。
const seconds = Number(process.env.DUEL_TIMEOUT_SECONDS ?? 3600);
const timeout = seconds * 1000;
if (!Number.isSafeInteger(seconds) || seconds < 1 || timeout > 2_147_483_647)
  throw new Error("DUEL_TIMEOUT_SECONDS 必须是 1 到 2147483 之间的整数");
mkdirSync(".tmp", { recursive: true });
const directory = mkdtempSync(join(".tmp", "duel-"));
console.info(`单挑整轮时限 ${seconds} 秒，记录目录 ${directory}`);
const result = spawnSync(
  process.execPath,
  [
    "node_modules/vitest/vitest.mjs",
    "run",
    "apps/web/tests/integration/modes/mcts-match.test.ts",
    "--mode",
    "duel",
    "--silent=false",
    "--disableConsoleIntercept",
    "--pool=threads",
  ],
  {
    stdio: "inherit",
    timeout,
    killSignal: "SIGKILL",
    env: {
      ...process.env,
      DUEL_DIRECTORY: directory,
      DUEL_DEADLINE: String(Date.now() + timeout),
    },
  },
);
if (
  result.error &&
  "code" in result.error &&
  result.error.code === "ETIMEDOUT"
) {
  console.error(
    `单挑整轮超时，已结束评测。已完成对局保存在 ${directory}，本轮不计入验收。`,
  );
  process.exitCode = 1;
} else if (result.error) throw result.error;
else process.exitCode = result.status ?? 1;
