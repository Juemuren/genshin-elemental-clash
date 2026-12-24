import { readFileSync } from "node:fs";
import type { Page } from "@playwright/test";

const fontUrl = "https://gec.font/NotoSansSC.woff2";
const font = readFileSync(
  new URL("../../assets/fonts/NotoSansSC-Variable.woff2", import.meta.url),
);

export const fontFace = `@font-face {
  font-family: "Noto Sans SC";
  font-style: normal;
  font-weight: 100 900;
  src: url("${fontUrl}") format("woff2");
}`;

export async function serveFont(page: Page) {
  await page.route(fontUrl, (route) =>
    route.fulfill({
      body: font,
      headers: {
        "content-type": "font/woff2",
        "access-control-allow-origin": "*",
      },
    }),
  );
}
