import { expect, type Page, test } from "@playwright/test";
import { openApp } from "./app";
import { selectTrainingCharacters } from "./training-setup";

function storeUrl(page: Page) {
  return page.evaluate(() => {
    const path = "/apps/web/src/features/session/store.ts";
    return (
      performance
        .getEntriesByType("resource")
        .find((e) => new URL(e.name).pathname === path)?.name ?? path
    );
  });
}
test.beforeEach(async ({ page }) => {
  await openApp(page);
  await page.getByRole("button", { name: "新建对局" }).click();
  await selectTrainingCharacters(page);
  await page.getByRole("button", { name: "开始训练" }).click();
  await expect(page.locator('[data-zone="hand"] button').first()).toBeVisible();
});
test("判定先盖牌，翻开后再显示结果", async ({ page }) => {
  await page.evaluate(
    async (path) => {
      const { matchStore }: typeof import("../../src/features/session/store") =
        await import(path);
      const { game, events } = matchStore.getState();
      const face = game?.player.hand[0];
      if (!game || !face) throw new Error("缺少判定牌");
      matchStore.setState({
        game: {
          ...game,
          decision: { kind: "replaceJudgmentPrompt", skill: "占卜" },
        },
        events: [
          {
            id: (events.at(-1)?.id ?? 0) + 1,
            message: {
              kind: "judged",
              character: { id: "木桩", seat: 1 },
              skill: "雷霆",
              face,
            },
          },
        ],
        restoredEventCount: 0,
      });
    },
    await storeUrl(page),
  );
  const panel = page.locator('[data-guide="center"] [role="status"]');
  await expect(panel.getByAltText("背面朝上的牌")).toBeVisible({
    timeout: 2200,
  });
  const log = page.locator('[data-region="events"]');
  await expect(log).not.toContainText("雷霆");
  await expect(panel.getByAltText("背面朝上的牌")).toHaveCount(0);
  await expect(log).toContainText("雷霆");
  await expect(panel.locator("figure strong")).toBeVisible();
  await expect(page.getByText(/请用占卜替换判定牌/)).toBeVisible();
  await page.evaluate(
    async (path) => {
      const { matchStore }: typeof import("../../src/features/session/store") =
        await import(path);
      const { game, events } = matchStore.getState();
      const face = game?.player.hand[1];
      if (!game || !face) throw new Error("缺少替换牌");
      matchStore.setState({
        game: { ...game, decision: undefined },
        events: [
          ...events,
          {
            id: (events.at(-1)?.id ?? 0) + 1,
            message: {
              kind: "judgmentReplaced",
              character: { id: "莫娜", seat: 0 },
              skill: "占卜",
              face,
            },
          },
          {
            id: (events.at(-1)?.id ?? 0) + 2,
            message: {
              kind: "judged",
              character: { id: "木桩", seat: 1 },
              skill: "雷霆",
              face,
            },
          },
        ],
      });
    },
    await storeUrl(page),
  );
  await expect(panel.getByText(/占卜.*替换判定牌/)).toBeVisible();
  await expect(panel.getByAltText("背面朝上的牌")).toBeVisible();
  await expect(panel.locator("figure strong")).toBeVisible();
  await expect(panel).toBeHidden();
});
test("海佑翻开判定牌后才允许选择角色", async ({ page }) => {
  await page.evaluate(
    async (path) => {
      const { matchStore }: typeof import("../../src/features/session/store") =
        await import(path);
      const store = matchStore.getState;
      store().leave();
      await store().start({
        mode: "训练模式",
        seed: 73,
        setup: {
          座位: [
            { character: "珊瑚宫心海", local: true },
            { character: "木桩", local: false },
          ],
          初始局面: {
            座位: [{ 手牌: ["普通攻击"] }, { 手牌: ["闪避"] }],
            牌堆顶: [],
          },
        },
      });
      await store().submit({ kind: "answer", option: "pass", cards: [] });
      await store().submit({ kind: "draw", count: 0 });
      const card = store().game?.player.hand[0];
      if (!card) throw new Error("缺少手牌");
      await store().submit({ kind: "skill", skill: "海佑", cards: [card.id] });
      if (!store().events.some((e) => e.message.kind === "judged"))
        throw new Error(
          JSON.stringify([store().error, store().game?.decision]),
        );
    },
    await storeUrl(page),
  );
  const target = page.locator('[data-seat="2"] [data-target-button]');
  expect(await target.count()).toBe(0);
  const panel = page.locator('[data-guide="center"] [role="status"]');
  await expect(panel.getByAltText("背面朝上的牌")).toBeVisible();
  expect(await target.count()).toBe(0);
  await expect(panel.locator("figure strong")).toBeVisible();
  await expect(target).toBeVisible();
});
