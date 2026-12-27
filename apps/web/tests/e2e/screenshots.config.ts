import { defineConfig } from "@playwright/test";
import base from "../../playwright.config";

export default defineConfig(base, {
  testDir: ".",
  testMatch: "screenshots.ts",
  fullyParallel: true,
  workers: 4,
  outputDir: "../../../../artifacts/ui-screenshots",
  projects: [{ name: "keyboard" }, { name: "gamepad" }],
});
