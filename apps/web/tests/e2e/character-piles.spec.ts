import { expect, type Page, test } from "@playwright/test";
import { openApp } from "./app";
import { screenBox, screenBoxes, screenPoint } from "./geometry";
import {
  expectInVisibleArea,
  expectPanelLayout,
  expectTouchTarget,
  fullscreenViewports,
  renderedTypography,
} from "./panel-layout";
import { swipeFrom } from "./touch";
import { selectTrainingCharacters } from "./training-setup";

async function preparePile(page: Page) {
  await openApp(page);
  await page.getByRole("button", { name: "新建对局" }).click();
  await selectTrainingCharacters(page);
  await page.getByRole("button", { name: "开始训练" }).click();
  await expect(page.locator('[data-guide="controls"]')).toBeVisible();
  await page.evaluate(async () => {
    const path =
      performance
        .getEntriesByType("resource")
        .find(
          (entry) =>
            new URL(entry.name).pathname ===
            "/apps/web/src/application/match/store.ts",
        )?.name ?? "/apps/web/src/application/match/store.ts";
    const { matchStore }: typeof import("../../src/application/match/store") =
      await import(path);
    const game = matchStore.getState().game;
    if (!game) throw Error("未进入对局");
    const 梅 = Array.from({ length: 30 }, (_, id) =>
      id === 0
        ? { id, kind: "", suit: "", rank: 0 }
        : { id, kind: "闪避", suit: "spade", rank: 4 },
    );
    const fighters = game.fighters.map((entry, i) =>
      i === 1
        ? {
            ...entry,
            fighter: {
              ...entry.fighter,
              piles: { ...entry.fighter.piles, 梅 },
            },
          }
        : entry,
    );
    const sample = game.player.hand[0];
    if (!sample) throw Error("缺少手牌");
    const hand = Array.from({ length: 18 }, (_, id) => ({
      ...sample,
      id: id + 1000,
    }));
    matchStore.setState({
      game: { ...game, fighters, player: { ...game.player, hand } },
    });
  });
}

test("角色牌上方的牌按权限展示，多张牌从右侧覆盖", async ({ page }) => {
  await preparePile(page);
  await page.getByRole("button", { name: "梅[30]" }).click();
  const dialog = page.getByRole("dialog", { name: "梅[30]" });
  const cards = dialog.locator("[data-card-row] button");
  await expect(cards).toHaveCount(30);
  const panelHeight = await dialog
    .locator("section")
    .evaluate((panel) => panel.clientHeight);
  const cardHeight = await cards
    .first()
    .evaluate((card: HTMLElement) => card.offsetHeight);
  expect(panelHeight).toBeLessThan(cardHeight * 2);
  await expect(cards.first().locator("img")).toBeVisible();
  await cards.first().hover({ position: { x: 5, y: 15 } });
  await expect(page.getByRole("tooltip")).toHaveCount(0);
  const [first, second] = await screenBoxes(cards);
  if (!first || !second) throw new Error("未显示相邻卡牌");
  expect(second.left).toBeLessThan(first.right);
  await cards.last().hover();
  await expect(dialog.getByRole("tooltip")).toContainText("闪避");
  await page.keyboard.press("Escape");
  await expect(dialog).toHaveCount(0);
});

test.describe("触屏角色牌堆", () => {
  test.use({
    hasTouch: true,
    isMobile: true,
    viewport: { width: 568, height: 320 },
  });
  test("全屏密集手牌不挤压技能和摸牌操作", async ({ page }) => {
    await preparePile(page);
    const skill = page.getByRole("button", { name: "黎明", exact: true });
    for (const size of fullscreenViewports) {
      await page.setViewportSize(size);
      await expect(page.locator("main")).toHaveAttribute(
        "data-rotated",
        String(size.width < size.height),
      );
      await expectInVisibleArea(skill, "技能");
      await expectTouchTarget(skill, 26);
      expect((await renderedTypography(skill)).fontSize).toBeGreaterThanOrEqual(
        11.9,
      );
      const skip = page.getByRole("button", { name: "摸 0 张", exact: true });
      await expectInVisibleArea(skip, "摸 0 张");
      await expectTouchTarget(skip, 28);
    }
  });
  test("密集手牌可在两个方向滑动且不挤占技能栏", async ({ page }) => {
    await preparePile(page);
    const cards = page.locator("[data-zone=hand] button");
    await expect(cards).toHaveCount(18);
    for (const rotated of [false, true]) {
      await page.setViewportSize(
        rotated ? { width: 320, height: 568 } : { width: 568, height: 320 },
      );
      await expect(page.locator("main")).toHaveAttribute(
        "data-rotated",
        String(rotated),
      );
      const first = await screenBox(cards.first()),
        next = await screenBox(cards.nth(1));
      expect(
        rotated ? next.top - first.top : next.left - first.left,
      ).toBeGreaterThanOrEqual(23);
      const origin = screenPoint(await screenBox(cards.nth(7)));
      const axis = { dx: rotated ? 0 : 1, dy: rotated ? 1 : 0 };
      await swipeFrom(page, { ...origin, ...axis }, 190);
      await expectInVisibleArea(cards.last(), "横滑可见末张手牌");
      await expectInVisibleArea(
        page.getByRole("button", { name: "黎明", exact: true }),
        "技能仍可见",
      );
      const back = screenPoint(await screenBox(cards.nth(6)));
      await swipeFrom(page, { ...back, ...axis }, -190);
      await expectInVisibleArea(cards.first(), "反向滑回第一张牌");
    }
  });
  test("横屏和模拟横屏下能逐张查看牌堆且不泄露暗牌", async ({ page }) => {
    await preparePile(page);
    for (const size of [
      { width: 568, height: 320 },
      { width: 320, height: 568 },
      { width: 798, height: 384 },
    ]) {
      await page.setViewportSize(size);
      await expect(page.locator("main")).toHaveAttribute(
        "data-rotated",
        String(size.width < size.height),
      );
      await page.getByRole("button", { name: "梅[30]" }).tap();
      const dialog = page.getByRole("dialog", { name: "梅[30]" });
      const body = dialog.locator("[data-card-row]");
      const cards = body.getByRole("button");
      const close = dialog.getByRole("button", { name: "关闭" });
      await expect(cards).toHaveCount(30);
      await expectTouchTarget(close);
      await expectTouchTarget(cards.first());
      await cards.first().tap();
      await expect(dialog.getByRole("tooltip")).toHaveCount(0);
      await cards.nth(1).tap();
      await expect(dialog.getByRole("tooltip")).toContainText("闪避");
      await cards.first().tap();
      await expectPanelLayout(page, {
        kind: "cards",
        body,
        action: close,
        cards,
      });
      await cards.last().tap();
      const tip = dialog.getByRole("tooltip");
      await expect(tip).toContainText("闪避");
      await expectInVisibleArea(tip, "末张牌的详情");
      await close.tap();
      await expect(dialog).toBeHidden();
    }
  });
});
