import { expect, type Page, test } from "@playwright/test";
import { openApp } from "./app";

async function openAbout(page: Page) {
  await openApp(page);
  await page.getByRole("button", { name: "关于" }).click();
  return page.getByRole("dialog", { name: "关于" });
}

test("关于弹窗显示构建版本并在独立弹窗提示已是最新", async ({ page }) => {
  const dialog = await openAbout(page);
  await expect(dialog.getByText(/^v\d+\.\d+\.\d+/)).toBeVisible();
  await dialog.getByRole("button", { name: "检查更新" }).click();
  const notice = page.getByRole("dialog", { name: "检查更新" });
  await expect(notice.getByText("已是最新版本")).toBeVisible();
  await notice.getByRole("button", { name: "关闭" }).click();
  await expect(notice).toBeHidden();
  await expect(dialog.getByText("已是最新版本")).toBeHidden();
});

test("发现新版本后在独立弹窗提示刷新", async ({ page }) => {
  await page.route("**/version.json", (route) =>
    route.fulfill({ json: { version: "9.9.9", commit: "abc1234" } }),
  );
  const dialog = await openAbout(page);
  await dialog.getByRole("button", { name: "检查更新" }).click();
  const notice = page.getByRole("dialog", { name: "检查更新" });
  await expect(
    notice.getByText("发现新版本 v9.9.9 · abc1234，点击刷新。"),
  ).toBeVisible();
  await page.evaluate(() => {
    (globalThis as { marker?: boolean }).marker = true;
  });
  await notice.getByRole("button", { name: "刷新" }).click();
  await expect
    .poll(() => page.evaluate(() => "marker" in globalThis))
    .toBe(false);
  await expect(dialog).toBeHidden();
});

test("版本文件请求失败时在独立弹窗提示检查失败", async ({ page }) => {
  let abort = false;
  await page.route("**/version.json", (route) => {
    if (abort) return route.abort();
    return route.fulfill({ status: 500 });
  });
  const dialog = await openAbout(page);
  const check = dialog.getByRole("button", { name: "检查更新" });
  const notice = page.getByRole("dialog", { name: "检查更新" });
  await check.click();
  await expect(notice.getByText("无法检查更新，请稍后重试。")).toBeVisible();
  await notice.getByRole("button", { name: "关闭" }).click();
  await expect(notice).toBeHidden();
  abort = true;
  await check.click();
  await expect(notice.getByText("无法检查更新，请稍后重试。")).toBeVisible();
  await notice.getByRole("button", { name: "关闭" }).click();
  await expect(notice).toBeHidden();
  await expect(check).toBeEnabled();
});
