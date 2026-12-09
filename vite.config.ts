import { defineConfig } from "vite";

export default defineConfig({
  base: "./",
  build: {
    rolldownOptions: {
      onLog(level, log, handler) {
        // This client-only app has no React Server Component boundary.
        if (
          level === "warn" &&
          log.code === "MODULE_LEVEL_DIRECTIVE" &&
          /[\\/]node_modules[\\/]framer-motion[\\/]/.test(log.id ?? "") &&
          log.message.includes('"use client"')
        ) {
          return;
        }
        handler(level, log);
      },
      output: {
        codeSplitting: {
          groups: [
            {
              name: "react-runtime",
              test: /[\\/]node_modules[\\/]react(?:-dom)?[\\/]/,
            },
            {
              name: "i18n",
              test: /[\\/]node_modules[\\/](?:i18next|react-i18next)[\\/]/,
            },
            {
              name: "motion",
              test: /[\\/]node_modules[\\/](?:framer-motion|motion(?:-dom|-utils)?)[\\/]/,
            },
          ],
        },
      },
    },
  },
});
