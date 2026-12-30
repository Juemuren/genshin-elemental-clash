import { expect, test } from "@playwright/test";
import { openApp } from "./app";
import {
  expectInVisibleArea,
  expectTouchTarget,
  fullscreenViewports,
} from "./panel-layout";
import { selectTrainingCharacters, setSeed } from "./training-setup";

test.describe("全屏触摸出牌", () => {
  test.use({
    hasTouch: true,
    isMobile: true,
    viewport: fullscreenViewports[0],
  });
  test("横屏和模拟横屏可以取消并重新出牌", async ({ page }) => {
    await setSeed(page, 422);
    await openApp(page);
    const button = (name: string) =>
      page.getByRole("button", { name, exact: true });
    await button("新建对局").tap();
    await selectTrainingCharacters(page);
    await button("开始训练").tap();
    await button("摸 0 张").tap();
    const attack = page
      .locator("[data-zone=hand]")
      .getByRole("button", { name: /普通攻击|元素攻击/ })
      .first();
    const use = button("使用"),
      cancel = button("取消选择");
    for (const size of fullscreenViewports) {
      await page.setViewportSize(size);
      await expect(page.locator("main")).toHaveAttribute(
        "data-rotated",
        String(size.width < size.height),
      );
      await attack.tap();
      await expect(use).toBeEnabled();
      for (const control of [use, cancel]) {
        await expectInVisibleArea(control, "出牌操作");
        await expectTouchTarget(control, 28);
      }
      await cancel.tap();
      await expect(cancel).toBeHidden();
    }
    await attack.tap();
    await use.tap();
    await expect(
      page.getByRole("img", { name: /^木桩 HP/ }),
    ).not.toHaveAccessibleName("木桩 HP 100 / 100");
  });
});
