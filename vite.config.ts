import { pageMetadata } from "@gec/web/resources";
import { defineConfig } from "vite";
import { VitePWA } from "vite-plugin-pwa";
import { buildInfo } from "./scripts/vite/build-info.ts";
import { webFonts } from "./scripts/vite/web-fonts.ts";

export default defineConfig({
  base: "./",
  publicDir: "assets/pwa",
  plugins: [
    buildInfo(),
    webFonts(),
    {
      name: "page-metadata",
      transformIndexHtml() {
        return [
          {
            tag: "title",
            children: pageMetadata.title
              .replaceAll("&", "&amp;")
              .replaceAll("<", "&lt;"),
          },
          {
            tag: "meta",
            attrs: { name: "description", content: pageMetadata.description },
          },
        ];
      },
    },
    VitePWA({
      injectRegister: "script-defer",
      manifest: {
        name: pageMetadata.title,
        short_name: pageMetadata.title,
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
          {
            platform: "webapp",
            url: "./manifest.webmanifest",
            // Desktop browsers require the absolute ID derived from start_url on Pages.
            id: "https://juemuren.github.io/genshin-elemental-clash/",
          } satisfies {
            platform: "webapp";
            url: string;
            id: `https://${string}`;
          },
        ],
      },
      workbox: {
        globPatterns: ["**/*.{html,js,css,svg,png,webp,woff,woff2}"],
        globIgnores: ["**/NotoSansSC-Variable-*.woff2"],
        // Reserve the precached HTML for offline use so it cannot shadow navigation.
        modifyURLPrefix: { "index.html": "index.html?offline" },
        navigateFallback: null,
        runtimeCaching: [
          {
            urlPattern: /\/NotoSansSC-Variable-[^/]+\.woff2$/,
            handler: "CacheFirst",
            options: {
              cacheName: "fallback-font",
              expiration: { maxEntries: 1 },
            },
          },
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
