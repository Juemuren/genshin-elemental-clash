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
  test("排序清空出牌选择，支持连续交换和按图鉴自动排序", async ({ page }) => {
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
    await expect(selected).toHaveCount(1);
    const order = () =>
      cards.evaluateAll((nodes) =>
        nodes.map((node) => Number(node.getAttribute("data-nav-id"))),
      );
    const before = await order();
    const sort = page.getByRole("button", { name: "排序", exact: true });
    const auto = page.getByRole("button", { name: "自动排序" });
    await expectTouchTarget(sort, 24);
    await expectTouchTarget(auto, 24);
    await sort.tap();
    await expect(selected).toHaveCount(0);
    await expect(
      page.getByRole("button", { name: "使用", exact: true }),
    ).toBeHidden();
    await cards.first().tap();
    await expect(selected).toHaveCount(1);
    await sort.tap();
    await expect(selected).toHaveCount(0);
    expect(await order()).toEqual(before);
    await sort.tap();
    await cards.first().tap();
    await cards.last().tap();
    await expect(sort).toHaveAttribute("aria-pressed", "true");
    expect(await order()).toEqual([before[3], before[1], before[2], before[0]]);
    await cards.first().tap();
    await cards.last().tap();
    expect(await order()).toEqual(before);
    await auto.tap();
    await expect(sort).toHaveAttribute("aria-pressed", "false");
    // 初始首尾为两张普通攻击，中间依次为闪避、纠缠之缘。
    expect(await order()).toEqual([before[3], before[0], before[1], before[2]]);
    expect(before[3]).toBeLessThan(Number(before[0]));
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
