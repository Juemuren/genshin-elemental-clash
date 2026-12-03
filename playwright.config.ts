import { defineConfig } from "@playwright/test";

export default defineConfig({
  testDir: "tests/e2e",
  use: { baseURL: "http://localhost:4173" },
  webServer: {
    command: "pnpm dev --host localhost --port 4173 --strictPort",
    url: "http://localhost:4173",
    timeout: 30_000,
  },
});
