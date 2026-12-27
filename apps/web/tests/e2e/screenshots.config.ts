import { resolve } from "node:path";
import { defineConfig } from "@playwright/test";
import base, { testResultsDir } from "../../playwright.config";

export default defineConfig(base, {
  testDir: ".",
  testMatch: "screenshots.ts",
  fullyParallel: true,
  workers: 4,
  outputDir: resolve(testResultsDir, "ui-screenshots"),
  projects: [{ name: "keyboard" }, { name: "gamepad" }, { name: "none" }],
});
