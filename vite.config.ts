import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { defineConfig, type Plugin } from "vite";
import { VitePWA } from "vite-plugin-pwa";

interface Build {
  version: string;
  commit: string | null;
}

function readCommit() {
  try {
    const commit = execFileSync("git", ["rev-parse", "--short", "HEAD"], {
      encoding: "utf8",
      stdio: ["ignore", "pipe", "ignore"],
    }).trim();
    return commit || null;
  } catch {
    return null;
  }
}

// Identifies the deployed build across page and version file.
const build: Build = {
  version: (
    JSON.parse(readFileSync("package.json", "utf8")) as { version: string }
  ).version,
  commit: readCommit(),
};

// The About dialog compares the page build with the last deployed one.
function buildFile(current: Build): Plugin {
  const body = JSON.stringify(current);
  return {
    name: "app-build",
    configureServer(server) {
      server.middlewares.use((request, response, next) => {
        if (request.url?.split("?")[0] !== "/version.json") return next();
        response.setHeader("Content-Type", "application/json");
        response.setHeader("Cache-Control", "no-store");
        response.end(body);
      });
    },
    generateBundle() {
      this.emitFile({ type: "asset", fileName: "version.json", source: body });
    },
  };
}

export default defineConfig({
  base: "./",
  publicDir: "assets/pwa",
  define: { __BUILD__: JSON.stringify(build) },
  plugins: [
    buildFile(build),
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
        related_applications: [
          { platform: "webapp", url: "./manifest.webmanifest" },
        ],
      },
      workbox: {
        globPatterns: ["**/*.{html,js,css,svg,png,webp,woff,woff2}"],
        // Reserve the precached HTML for offline use so it cannot shadow navigation.
        modifyURLPrefix: { "index.html": "index.html?offline" },
        navigateFallback: null,
        runtimeCaching: [
          {
            urlPattern: ({ request }) => request.mode === "navigate",
            handler: "NetworkOnly",
            options: {
              fetchOptions: { cache: "no-cache" },
              precacheFallback: { fallbackURL: "index.html?offline" },
            },
          },
        ],
        // Update the offline bundle without reloading games in progress.
        skipWaiting: true,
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
          groups: [{ name: "app", test: /[\\/]web[\\/]ui[\\/]main\.tsx$/ }],
        },
      },
    },
  },
});
