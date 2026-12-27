import { resolve } from "node:path";
import { defineConfig } from "@playwright/test";

// Playwright 强制为 worker 设置 FORCE_COLOR=1。父进程沿用无色输出，
// 避免 worker 同时继承两个互斥的颜色选项。
if (process.env.NO_COLOR !== undefined) {
  process.env.FORCE_COLOR ??= "0";
  delete process.env.NO_COLOR;
}

const port = process.env.CI ? 4173 : 5173;
const baseURL = `http://localhost:${port}`;
export const testResultsDir = resolve(
  import.meta.dirname,
  "../../test-results",
);

export default defineConfig({
  reporter: process.env.CI ? "list" : "dot",
  outputDir: resolve(testResultsDir, "e2e"),
  testDir: "tests/e2e",
  use: { baseURL },
  webServer: {
    cwd: resolve(import.meta.dirname, "../.."),
    command: `pnpm dev --host localhost --port ${port} --strictPort`,
    url: baseURL,
    reuseExistingServer: !process.env.CI,
    timeout: 30_000,
  },
});
