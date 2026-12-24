import { expect, type Page, test } from "@playwright/test";
import { openApp } from "./app";
import { expectPanelLayout, expectTouchTarget } from "./panel-layout";
import { selectTrainingCharacters } from "./training-setup";

test.use({
  hasTouch: true,
  isMobile: true,
  viewport: { width: 568, height: 320 },
});

async function startTraining(page: Page) {
  await openApp(page);
  await page.getByRole("button", { name: "新建对局" }).tap();
  await selectTrainingCharacters(page);
  await page.getByRole("button", { name: "开始训练" }).tap();
}

async function finishTraining(page: Page) {
  await page.getByRole("button", { name: "暂停", exact: true }).tap();
  await page.getByRole("button", { name: "继续对局" }).tap();
  // 训练模式从第三轮开放投降。
  for (let round = 1; round < 3; round++) {
    await page.getByRole("button", { name: "跳过摸牌" }).tap();
    await page.getByRole("button", { name: "结束出牌" }).tap();
  }
  await page.getByRole("button", { name: "投降", exact: true }).tap();
  await page.getByRole("button", { name: "确认投降" }).tap();
}

test("小屏暂停后可继续对局并查看训练牌堆首尾", async ({ page }) => {
  await startTraining(page);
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
    await expectPanelLayout(page, {
      kind: "cards",
      body: pile.locator("[data-pile-grid]"),
      action: close,
      cards: pile.locator("[data-pile-cell] button"),
    });
    await close.tap();
    await expect(pile).toBeHidden();
  }
  // 训练模式从第三轮开放投降。
  await page.getByRole("button", { name: "暂停", exact: true }).tap();
  await page.getByRole("button", { name: "继续对局" }).tap();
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

test("小屏暂停存档表单在旋转后可填写和取消", async ({ page }) => {
  await startTraining(page);
  for (const size of [
    { width: 568, height: 320 },
    { width: 320, height: 568 },
  ]) {
    await page.setViewportSize(size);
    await page.getByRole("button", { name: "暂停", exact: true }).tap();
    const panel = page.getByRole("dialog", { name: "对局已暂停" });
    await expect(panel).toBeInViewport({ ratio: 0.99 });
    for (const control of await panel.getByRole("button").all()) {
      await expectTouchTarget(control);
    }
    await page.getByRole("button", { name: "手动存档", exact: true }).tap();
    const form = page.getByRole("dialog", { name: "手动存档" });
    await expect(form).toBeInViewport({ ratio: 0.99 });
    const name = form.getByRole("textbox");
    await expectTouchTarget(name);
    for (const control of await form.getByRole("button").all()) {
      await expectTouchTarget(control);
    }
    await name.fill("暂停测试");
    await form.getByRole("button", { name: "取消" }).tap();
    await expect(form).toHaveCount(0);
    await page.getByRole("button", { name: "继续对局" }).tap();
  }
});

for (const ratio of ["4:3", "16:9", "21:9"]) {
  test(`小屏 ${ratio} 结算长文案在横屏和旋转后可读`, async ({ page }) => {
    const button = (name: string) =>
      page.getByRole("button", { name, exact: true });
    await openApp(page);
    await button("设置").tap();
    await page.getByRole("combobox", { name: "宽高比" }).tap();
    await page.getByRole("option", { name: ratio, exact: true }).tap();
    await button("关闭").tap();
    await startTraining(page);
    await finishTraining(page);
    const result = page.getByRole("status").filter({ hasText: "失败" });
    await expect(result).toBeVisible();
    // 拼出最长的一类结算原因，确认不同宽高比下不会溢出或被裁剪。
    await page.evaluate(async () => {
      const path =
        performance
          .getEntriesByType("resource")
          .find(
            (entry) =>
              new URL(entry.name).pathname === "/apps/web/application/match.ts",
          )?.name ?? "/apps/web/application/match.ts";
      const { useMatch }: typeof import("../../application/match") =
        await import(path);
      const { events } = useMatch.getState();
      useMatch.setState({
        events: [
          ...events,
          {
            id: (events.at(-1)?.id ?? 0) + 1,
            message: {
              kind: "finished",
              result: "defeat",
              reason: {
                kind: "died",
                character: { seat: 2, id: "莫娜 / 迪卢克" },
              },
            },
          },
        ],
      });
    });
    for (const size of [
      { width: 568, height: 320 },
      { width: 320, height: 568 },
    ]) {
      await page.setViewportSize(size);
      await expect(result).toBeInViewport({ ratio: 0.99 });
      const reason = result.locator("p");
      await expect(reason).toHaveText("莫娜 | 迪卢克阵亡");
      await expect(reason).toBeInViewport({ ratio: 0.99 });
      const metrics = await reason.evaluate((element) => {
        const rect = element.getBoundingClientRect();
        // 面积比不受舞台旋转影响。
        const scale = Math.sqrt(
          (rect.width * rect.height) /
            (element.clientWidth * element.clientHeight),
        );
        const style = getComputedStyle(element);
        return {
          fontSize: Number.parseFloat(style.fontSize) * scale,
          lineHeight: Number.parseFloat(style.lineHeight) * scale,
          overflow: element.scrollWidth - element.clientWidth,
        };
      });
      expect(metrics.fontSize, "结算字号").toBeGreaterThanOrEqual(14);
      expect(metrics.overflow, "结算文案横向溢出").toBeLessThanOrEqual(1);
      await expect(result.locator("h2")).toBeInViewport({ ratio: 0.99 });
    }
  });
}
