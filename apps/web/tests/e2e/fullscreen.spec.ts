import { expect, test } from "@playwright/test";
import { openApp } from "./app";
import { expectCenteredMenu, screenBox, tolerance } from "./geometry";
import {
  expectPanelLayout,
  expectTouchTarget,
  inspectSettingsRows,
} from "./panel-layout";

for (const touch of [false, true]) {
  test.describe(touch ? "移动端" : "桌面端", () => {
    test.use({
      hasTouch: touch,
      isMobile: touch,
      viewport: touch
        ? { width: 844, height: 390 }
        : { width: 1280, height: 720 },
    });

    test("宽高比与键位提示共用下拉控件，矮屏可滚动查看全部操作设置", async ({
      page,
    }) => {
      if (touch) await page.setViewportSize({ width: 568, height: 320 });
      await openApp(page);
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
      await choice.click();
      await expectCenteredMenu(page.getByRole("listbox"));
      await page.keyboard.press("Escape");
      await expect(choice).toBeFocused();
      await dialog.getByRole("tab", { name: "操作" }).click();
      await expect(choice).toHaveAccessibleName("键位提示");
      expect(await size()).toEqual(ratio);
      const panel = dialog.getByRole("tabpanel");
      const layout = {
        kind: "controls",
        body: panel,
        action: dialog.getByRole("button", { name: "关闭", exact: true }),
        controls: panel
          .getByRole("checkbox")
          .or(choice)
          .or(panel.getByRole("button")),
      } as const;
      await expectPanelLayout(page, layout);
      if (touch) {
        for (const [width, height] of [
          [320, 568],
          [667, 320],
          [844, 381],
          [844, 382],
          [844, 383],
        ] as const) {
          await page.setViewportSize({ width, height });
          await expectPanelLayout(page, layout);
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

    test("放大系统字体后设置项换行且不遮挡操作", async ({ page }) => {
      const client = await page.context().newCDPSession(page);
      await client.send("Page.setFontSizes", {
        fontSizes: { standard: 28, fixed: 28 },
      });
      if (touch) await page.setViewportSize({ width: 568, height: 320 });
      await openApp(page);
      await page.getByRole("button", { name: "设置", exact: true }).click();
      const dialog = page.getByRole("dialog", { name: "设置" });
      const panel = dialog.getByRole("tabpanel");
      expect(
        await panel.evaluate((el) =>
          Number.parseFloat(getComputedStyle(el).fontSize),
        ),
        "设置字号随系统字体放大",
      ).toBeGreaterThanOrEqual(24);
      for (const tab of ["界面", "操作"]) {
        await dialog.getByRole("tab", { name: tab }).click();
        const report = await inspectSettingsRows(panel);
        expect(report.overflow, `${tab}面板横向溢出`).toBeLessThanOrEqual(1);
        for (const row of report.rows) {
          expect(row.outside, `${tab}${row.tag}文本越界`).toBe(0);
          expect(row.overlaps, `${tab}${row.tag}文本遮挡控件`).toBe(0);
          expect(row.fits, `${tab}${row.tag}内容撑破行`).toBe(true);
        }
        const controls = panel
          .getByRole("checkbox")
          .or(panel.getByRole("combobox"))
          .or(panel.getByRole("button"));
        await expect(controls.first()).toBeVisible();
        const last = controls.last();
        await panel.evaluate((el) => {
          el.scrollTop = el.scrollHeight;
        });
        await expect(last).toBeInViewport({ ratio: 0.99 });
        if (touch) await expectTouchTarget(last);
        await expect(
          dialog.getByRole("button", { name: "关闭", exact: true }),
        ).toBeInViewport({ ratio: 0.99 });
      }
    });

    test("查看自动选择目标说明不会改变开关状态", async ({ page }) => {
      await openApp(page);
      const action = touch ? "tap" : "click";
      await page.getByRole("button", { name: "设置" })[action]();
      const dialog = page.getByRole("dialog", { name: "设置" });
      const bounds = await screenBox(dialog);
      await dialog.getByRole("tab", { name: "操作" })[action]();
      await expect(dialog.getByRole("tabpanel", { name: "界面" })).toBeHidden();
      expect(await screenBox(dialog)).toEqual(bounds);
      const group = page.getByRole("tabpanel", { name: "操作" });
      const help = group.getByRole("button", { name: "自动选择目标说明" });
      const toggle = group.getByRole("checkbox", { name: "自动选择目标" });
      const hint = group.getByRole("tooltip");
      const toggleBounds = await screenBox(toggle);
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
      expect(await screenBox(toggle)).toEqual(toggleBounds);
      expect(await screenBox(dialog)).toEqual(bounds);
      await expect(toggle).toBeChecked();
      if (touch) {
        await expectTouchTarget(help);
        await page.setViewportSize({ width: 390, height: 844 });
        await expect(hint).toBeInViewport({ ratio: 1 });
        await expect
          .poll(async () => {
            const button = await screenBox(help);
            const bubble = await screenBox(hint);
            return Math.abs(button.left - bubble.right - 6);
          })
          .toBeLessThan(tolerance.contract);
      }
      await help[action]();
      await expect(hint).toBeHidden();
    });

    test("设置可切换全屏并同步浏览器退出", async ({ page }) => {
      await openApp(page);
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
