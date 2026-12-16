import { defineConfig } from "vite";
import { VitePWA } from "vite-plugin-pwa";

export default defineConfig({
  base: "./",
  publicDir: "assets/pwa",
  plugins: [
    VitePWA({
      injectRegister: "script-defer",
      manifest: {
        name: "原神杀",
        short_name: "原神杀",
        lang: "zh-CN",
        start_url: "./",
        scope: "./",
        display: "standalone",
        background_color: "#202442",
        theme_color: "#202442",
        icons: [192, 512].map((size) => ({
          src: `icon-${size}.png`,
          sizes: `${size}x${size}`,
          type: "image/png",
        })),
      },
      workbox: {
        globPatterns: ["**/*.{html,js,css,svg,png,webp,woff,woff2}"],
        // Keep ongoing games on their current version until all tabs close.
        skipWaiting: false,
        clientsClaim: false,
      },
    }),
  ],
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
