import { expect, test } from "@playwright/test";

for (const touch of [false, true]) {
  test.describe(touch ? "移动端" : "桌面端", () => {
    test.use({
      hasTouch: touch,
      isMobile: touch,
      viewport: touch
        ? { width: 844, height: 390 }
        : { width: 1280, height: 720 },
    });

    test("设置可切换全屏并同步浏览器退出", async ({ page }) => {
      await page.goto("/");
      const action = touch ? "tap" : "click";
      await page.getByText("设置", { exact: true })[action]();
      const toggle = page.getByRole("checkbox", { name: "全屏" });
      await toggle[action]();
      await expect(toggle).toBeChecked();
      await toggle[action]();
      await expect(toggle).not.toBeChecked();
      await toggle[action]();
      await expect(toggle).toBeChecked();
      await page.evaluate(() => document.exitFullscreen());
      await expect(toggle).not.toBeChecked();
    });
  });
}
