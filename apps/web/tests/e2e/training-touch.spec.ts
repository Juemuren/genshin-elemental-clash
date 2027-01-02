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
  test("点按排序可以取消，移动手牌后保留出牌选择", async ({ page }) => {
    await setSeed(page, 422);
    await openApp(page);
    await page.getByRole("button", { name: "新建对局" }).tap();
    await selectTrainingCharacters(page);
    await page.getByRole("button", { name: "开始训练" }).tap();
    await page.getByRole("button", { name: "摸 0 张" }).tap();
    const hand = page.locator("[data-zone=hand]");
    const cards = hand.getByRole("button");
    await cards
      .filter({ hasText: /普通攻击|元素攻击/ })
      .first()
      .tap();
    const selected = hand.getByRole("button", { pressed: true });
    const id = await selected.getAttribute("data-nav-id");
    const order = () =>
      cards.evaluateAll((nodes) =>
        nodes.map((node) => node.getAttribute("data-nav-id")),
      );
    const before = await order();
    const sort = page.getByRole("checkbox", { name: "排序" });
    await sort.tap();
    await cards.first().tap();
    await sort.tap();
    expect(await order()).toEqual(before);
    await sort.tap();
    await cards.first().tap();
    await cards.last().tap();
    await expect(sort).not.toBeChecked();
    expect(await order()).toEqual([...before.slice(1), before[0]]);
    expect(await selected.getAttribute("data-nav-id")).toBe(id);
    await expect(
      page.getByRole("button", { name: "使用", exact: true }),
    ).toBeEnabled();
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
