import { expect, test } from "@playwright/test";
import { openApp } from "./app";
import { expectPanelLayout, expectTouchTarget } from "./panel-layout";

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
        const report = await panel.evaluate((el) => {
          const rows = [...el.children];
          const controlsInRow = (row: Element) => [
            ...row.querySelectorAll("button, input, [role=combobox]"),
          ];
          const textRects = (row: Element) => {
            const rects: DOMRect[] = [];
            const controls = controlsInRow(row);
            const walker = document.createTreeWalker(row, NodeFilter.SHOW_TEXT);
            for (let node = walker.nextNode(); node; node = walker.nextNode()) {
              // 控件自身的标签文字不能算作与它重叠。
              if (
                node.parentElement &&
                controls.some((control) => control.contains(node.parentElement))
              )
                continue;
              const range = document.createRange();
              range.selectNodeContents(node);
              rects.push(...Array.from(range.getClientRects()));
            }
            return rects;
          };
          return {
            overflow: el.scrollWidth - el.clientWidth,
            rows: rows.map((row) => {
              const box = row.getBoundingClientRect();
              const texts = textRects(row);
              const outside = texts.filter(
                (rect) =>
                  rect.right > box.right + 1 || rect.left < box.left - 1,
              ).length;
              // 文本与控件不能互相遮挡，换行后各自在自己的位置上。
              const controls = controlsInRow(row).map((control) =>
                control.getBoundingClientRect(),
              );
              const overlaps = texts.filter((text) =>
                controls.some(
                  (control) =>
                    text.right > control.left + 1 &&
                    text.left < control.right - 1 &&
                    text.bottom > control.top + 1 &&
                    text.top < control.bottom - 1,
                ),
              ).length;
              return {
                tag: row.tagName,
                outside,
                overlaps,
                fits: row.scrollHeight <= row.clientHeight + 1,
              };
            }),
          };
        });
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
