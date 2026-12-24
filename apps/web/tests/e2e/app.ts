import type { Page } from "@playwright/test";
import { font } from "../../../../assets/fonts";

/** 等待界面自带字体加载完成，避免不同平台回退字体影响布局测量。 */
export async function waitForFonts(page: Page) {
  await page.waitForFunction(
    () => (document.getElementById("root")?.textContent?.length ?? 0) > 0,
  );
  await page.evaluate(
    async ({ family }) => {
      await document.fonts.load(`16px "${family}"`, "原神杀 0123456789");
      await document.fonts.ready;
    },
    { family: font.family },
  );
}

export async function openApp(page: Page, path = "/") {
  await page.goto(path);
  await waitForFonts(page);
}

export async function reloadApp(page: Page) {
  await page.reload();
  await waitForFonts(page);
}
