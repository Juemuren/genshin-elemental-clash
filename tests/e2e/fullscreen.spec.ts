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

    test("查看自动选择目标说明不会改变开关状态", async ({ page }) => {
      await page.goto("/");
      const action = touch ? "tap" : "click";
      await page.getByRole("button", { name: "设置" })[action]();
      const dialog = page.getByRole("dialog", { name: "设置" });
      const bounds = await dialog.boundingBox();
      await dialog.getByRole("tab", { name: "操作" })[action]();
      await expect(dialog.getByRole("tabpanel", { name: "界面" })).toBeHidden();
      expect(await dialog.boundingBox()).toEqual(bounds);
      const group = page.getByRole("tabpanel", { name: "操作" });
      const help = group.getByRole("button", { name: "自动选择目标说明" });
      const toggle = group.getByRole("checkbox", { name: "自动选择目标" });
      const hint = group.getByText("只有一个目标时会自动选择该目标");
      await expect(hint).toBeHidden();
      await help[action]();
      await expect(hint).toBeVisible();
      expect(await dialog.boundingBox()).toEqual(bounds);
      await expect(toggle).toBeChecked();
      await help[action]();
      await expect(hint).toBeHidden();
    });

    test("设置可切换全屏并同步浏览器退出", async ({ page }) => {
      await page.goto("/");
      const action = touch ? "tap" : "click";
      await page.getByRole("button", { name: "设置", exact: true })[action]();
      const toggle = page
        .getByRole("tabpanel", { name: "界面" })
        .getByRole("checkbox", { name: "全屏" });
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
