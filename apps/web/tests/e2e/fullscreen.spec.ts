import { expect, test } from "@playwright/test";
import { expectPanelLayout } from "./panel-layout";

for (const touch of [false, true]) {
  test.describe(touch ? "移动端" : "桌面端", () => {
    test.use({
      hasTouch: touch,
      isMobile: touch,
      viewport: touch
        ? { width: 844, height: 390 }
        : { width: 1280, height: 720 },
    });

    test("宽高比与键位提示共用下拉控件，操作设置在矮屏上完整可见", async ({
      page,
    }) => {
      if (touch) await page.setViewportSize({ width: 568, height: 320 });
      await page.goto("/");
      await page.getByRole("button", { name: "设置", exact: true }).click();
      const dialog = page.getByRole("dialog");
      const choice = dialog.getByRole("combobox");
      const size = () =>
        choice.evaluate((el) => [
          el.tagName,
          el.clientWidth,
          el.clientHeight,
          getComputedStyle(el).borderRadius,
        ]);
      const ratio = await size();
      await dialog.getByRole("tab", { name: "操作" }).click();
      await expect(choice).toHaveAccessibleName("键位提示");
      expect(await size()).toEqual(ratio);
      const panel = dialog.getByRole("tabpanel");
      const layout = {
        kind: "controls",
        body: panel,
        action: dialog.getByRole("button", { name: "关闭", exact: true }),
        controls: panel.getByRole("checkbox").or(choice),
      } as const;
      await expectPanelLayout(layout);
      if (touch) {
        for (const [width, height] of [
          [320, 568],
          [667, 320],
          [844, 381],
          [844, 382],
          [844, 383],
        ] as const) {
          await page.setViewportSize({ width, height });
          await expectPanelLayout(layout);
        }
        await expect(panel).toHaveCSS("font-size", "18px");
        for (const box of await panel.getByRole("checkbox").all()) {
          expect(
            await box.evaluate((el) =>
              Math.min(el.clientWidth, el.clientHeight),
            ),
          ).toBeGreaterThanOrEqual(44);
        }
      }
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
      const hint = group.getByRole("tooltip");
      const toggleBounds = await toggle.boundingBox();
      await expect(hint).toBeHidden();
      if (!touch) {
        await help.hover();
        await expect(hint).toBeVisible();
        await toggle.hover();
        await expect(hint).toBeHidden();
        await page.keyboard.press("Tab");
        await expect(help).toBeFocused();
        await expect(hint).toBeVisible();
        await page.keyboard.press("Escape");
        await expect(hint).toBeHidden();
      }
      await help[action]();
      await expect(hint).toBeInViewport({ ratio: 1 });
      await expect(hint).toContainText("只有一个目标时会自动选择该目标");
      expect(await toggle.boundingBox()).toEqual(toggleBounds);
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
