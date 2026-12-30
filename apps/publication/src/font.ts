import { readFileSync } from "node:fs";
import type { Page } from "@playwright/test";
import { fontFaceCss, font as shared } from "../../../assets/fonts";

const fontUrl = `https://gec.font/${shared.file}`;
const font = readFileSync(
  new URL(`../../../assets/fonts/${shared.file}`, import.meta.url),
);

export const fontFace = fontFaceCss(fontUrl);
export const fontLoadSpec = `16px "${shared.family}"`;
export const fontStack = shared.stack;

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
