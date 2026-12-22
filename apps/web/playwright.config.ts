import { defineConfig } from "@playwright/test";

const port = process.env.CI ? 4173 : 5173;
const baseURL = `http://localhost:${port}`;

export default defineConfig({
  outputDir: "../../test-results",
  testDir: "tests/e2e",
  use: { baseURL },
  webServer: {
    cwd: "../..",
    command: `pnpm dev --host localhost --port ${port} --strictPort`,
    url: baseURL,
    reuseExistingServer: !process.env.CI,
    timeout: 30_000,
  },
});
