import type { Page } from "@playwright/test";

/** 等待界面自带字体加载完成，避免不同平台回退字体影响布局测量。 */
export async function waitForFonts(page: Page) {
  await page.waitForFunction(
    () => (document.getElementById("root")?.textContent?.length ?? 0) > 0,
  );
  await page.evaluate(async () => {
    await document.fonts.load('16px "Noto Sans SC"', "原神杀 0123456789");
    await document.fonts.ready;
  });
}

export async function openApp(page: Page, path = "/") {
  await page.goto(path);
  await waitForFonts(page);
}

export async function reloadApp(page: Page) {
  await page.reload();
  await waitForFonts(page);
}
