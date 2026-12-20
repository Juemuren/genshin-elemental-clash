import { defineConfig } from "@playwright/test";

export default defineConfig({
  outputDir: "../../test-results",
  testDir: "tests/e2e",
  use: { baseURL: "http://localhost:4173" },
  webServer: {
    cwd: "../..",
    command: "pnpm dev --host localhost --port 4173 --strictPort",
    url: "http://localhost:4173",
    timeout: 30_000,
  },
});
