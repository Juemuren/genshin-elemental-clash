import { defineConfig } from "vitest/config";
import { buildInfo } from "./scripts/vite/build-info.ts";

export default defineConfig({
  plugins: [buildInfo()],
  test: {
    include: [
      "tests/{unit,integration}/**/*.test.ts",
      "{apps,packages}/*/tests/{unit,integration}/**/*.test.ts",
    ],
  },
});
