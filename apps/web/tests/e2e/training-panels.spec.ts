import { expect, test } from "@playwright/test";
import { expectPanelLayout } from "./panel-layout";
import { selectTrainingCharacters } from "./training-setup";

test.use({
  hasTouch: true,
  isMobile: true,
  viewport: { width: 568, height: 320 },
});

test("小屏暂停后可继续对局并查看训练牌堆首尾", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "新建对局" }).tap();
  await selectTrainingCharacters(page);
  await page.getByRole("button", { name: "开始训练" }).tap();
  for (const size of [
    { width: 568, height: 320 },
    { width: 320, height: 568 },
  ]) {
    await page.setViewportSize(size);
    await page.getByRole("button", { name: "暂停", exact: true }).tap();
    const resume = page.getByRole("button", { name: "继续对局" });
    await expect(page.getByRole("dialog")).toBeInViewport({ ratio: 0.99 });
    await expect(resume).toBeInViewport({ ratio: 0.99 });
    await resume.tap();
    await page.locator('[data-zone="deck"]').tap();
    const pile = page.getByRole("dialog", { name: "牌堆管理" });
    const close = pile.getByRole("button", { name: "关闭", exact: true });
    await expectPanelLayout({
      kind: "cards",
      body: pile.locator("[data-pile-grid]"),
      action: close,
      cards: pile.locator("[data-pile-cell] button"),
    });
    await close.tap();
    await expect(pile).toBeHidden();
  }
  // 训练模式从第三轮开放投降。
  for (let round = 1; round < 3; round++) {
    await page.getByRole("button", { name: "跳过摸牌" }).tap();
    await page.getByRole("button", { name: "结束出牌" }).tap();
  }
  await page.getByRole("button", { name: "投降", exact: true }).tap();
  await page.getByRole("button", { name: "确认投降" }).tap();
  const result = page.getByRole("status");
  await expect(result).toBeInViewport({ ratio: 0.99 });
  await expect(result.locator("p")).toBeInViewport({ ratio: 0.99 });
  await page.getByRole("button", { name: "返回", exact: true }).tap();
  await expect(page.getByRole("button", { name: "开始训练" })).toBeVisible();
});
