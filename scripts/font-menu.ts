import assert from "node:assert/strict";
import { resolve } from "node:path";
import { chromium } from "@playwright/test";
import { build, normalizePath, preview } from "vite";

export async function menuText(dir: string, verify: boolean) {
  const outDir = resolve(dir, "dist");
  const staged = normalizePath(resolve(dir));
  await build({
    logLevel: "error",
    build: { outDir, emptyOutDir: true },
    plugins: [
      {
        name: "staged-web-fonts",
        enforce: "pre",
        // Vite 直接解析 HTML 预加载链接，不经过下方的模块解析钩子。
        transformIndexHtml: {
          order: "pre",
          handler(html) {
            return html.replace(
              "/assets/fonts/NotoSansSC-Menu.woff2",
              "#staged-menu-font",
            );
          },
        },
        resolveId(id) {
          const file = id.match(
            /\/assets\/fonts\/(NotoSansSC-(?:Menu|Game)\.woff2|ranges\.json)$/u,
          )?.[1];
          if (file) return `${staged}/${file}`;
        },
      },
      {
        name: "preload-staged-menu",
        transformIndexHtml(html, { bundle }) {
          const menu = Object.keys(bundle ?? {}).find((file) =>
            /NotoSansSC-Menu-[^/]+\.woff2$/u.test(file),
          );
          if (!verify && !menu) return html;
          assert(menu);
          return html.replace("#staged-menu-font", `./${menu}`);
        },
      },
    ],
  });
  const server = await preview({
    configFile: false,
    build: { outDir },
    preview: { host: "127.0.0.1", port: 0 },
  });
  try {
    const url = server.resolvedUrls?.local[0];
    assert(url);
    const browser = await chromium.launch();
    try {
      const chars = new Map<string, string>();
      for (const viewport of [
        { width: 1280, height: 800 },
        { width: 390, height: 844 },
      ]) {
        const page = await browser.newPage({
          viewport,
          locale: "zh-CN",
          serviceWorkers: "block",
        });
        await page.goto(url);
        await page.locator("h1").waitFor();
        for (const keyboard of [false, true]) {
          if (keyboard) await page.keyboard.press("Tab");
          const visible = await page.evaluate(async () => {
            await new Promise<void>((done) =>
              requestAnimationFrame(() => requestAnimationFrame(() => done())),
            );
            await document.fonts.ready;
            // biome-ignore lint/performance/useDomNodeTextContent: 需要排除已挂载但隐藏的大厅和设置面板。
            const text = [document.body.innerText];
            for (const element of document.querySelectorAll("body *")) {
              if (!element.checkVisibility({ visibilityProperty: true }))
                continue;
              if (
                element instanceof HTMLInputElement ||
                element instanceof HTMLTextAreaElement
              )
                text.push(element.value || element.placeholder);
              for (const pseudo of ["::before", "::after"]) {
                const content = getComputedStyle(element, pseudo).content;
                if (content.startsWith('"')) text.push(content.slice(1, -1));
              }
            }
            return text.join("\n");
          });
          for (const line of visible.split(/\s+/u))
            for (const char of line) chars.set(char, `主菜单「${line}」`);
        }
        if (verify) {
          assert(
            await page.evaluate(() =>
              Array.from(document.fonts).some(
                (face) =>
                  face.family.includes("Noto Sans SC") &&
                  face.status === "loaded",
              ),
            ),
            "菜单字体未加载",
          );
          const requests = await page.evaluate(() =>
            performance
              .getEntriesByType("resource")
              .map((entry) => entry.name.split("/").at(-1))
              .filter((name) => name?.endsWith(".woff2")),
          );
          assert.equal(requests.length, 1, requests.join(", "));
          assert.match(requests[0] ?? "", /^NotoSansSC-Menu-/u);
        }
        await page.close();
      }
      return chars;
    } finally {
      await browser.close();
    }
  } finally {
    await server.close();
  }
}
