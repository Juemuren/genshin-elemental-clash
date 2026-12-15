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
          /[\\/]node_modules[\\/](?:framer-motion|lucide-react)[\\/]/.test(
            log.id ?? "",
          ) &&
          log.message.includes('"use client"')
        ) {
          return;
        }
        handler(level, log);
      },
      output: {
        strictExecutionOrder: true,
        codeSplitting: {
          includeDependenciesRecursively: true,
          minSize: 100_000,
          maxSize: 500_000,
          groups: [{ name: "app", test: /[\\/]src[\\/]ui[\\/]main\.tsx$/ }],
        },
      },
    },
  },
});
