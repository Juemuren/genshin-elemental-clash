import { expect, test } from "@playwright/test";
import { openApp } from "./app";
import { selectTrainingCharacters } from "./training-setup";

test("拼点时对方先盖牌，确认后同时揭晓两张牌", async ({ page }) => {
  await openApp(page);
  await page.getByRole("button", { name: "新建对局" }).click();
  await selectTrainingCharacters(page);
  await page.getByRole("button", { name: "开始训练" }).click();
  await expect(page.locator('[data-zone="hand"] button').first()).toBeVisible();
  await page.evaluate(async () => {
    const path =
      performance
        .getEntriesByType("resource")
        .find(
          (e) =>
            new URL(e.name).pathname ===
            "/apps/web/src/application/match/store.ts",
        )?.name ?? "/apps/web/src/application/match/store.ts";
    const { matchStore }: typeof import("../../src/application/match/store") =
      await import(path);
    matchStore.getState().leave();
    const store = matchStore.getState;
    await store().start({
      mode: "训练模式",
      seed: 73,
      setup: {
        座位: [
          { character: "迪卢克", local: true },
          { character: "木桩", local: false },
        ],
        初始局面: {
          座位: [{ 手牌: ["蔓生飞叶", "普通攻击"] }, { 手牌: ["闪避"] }],
          牌堆顶: [],
        },
      },
    });
    await store().submit({ kind: "draw", count: 0 });
    const leaf = store().game?.player.hand.find((c) => c.kind === "蔓生飞叶");
    if (!leaf) throw new Error("缺少蔓生飞叶");
    await store().submit({ kind: "play", card: leaf.id, target: 1 });
  });
  const panel = page.locator('[data-guide="center"] [role="status"]');
  await expect(panel.locator("figcaption")).toHaveText(["1 号位", "2 号位"]);
  await expect(panel.getByText("选牌中")).toBeVisible();
  await expect(panel.getByAltText("背面朝上的牌")).toHaveCount(1);
  await page
    .locator('[data-zone="hand"] button')
    .filter({ hasText: "普通攻击" })
    .first()
    .click();
  await page.getByRole("button", { name: /确认选择/ }).click({ timeout: 3000 });
  await expect(panel.getByText("普通攻击")).toBeVisible();
  await expect(panel.getByText("闪避")).toBeVisible();
  await expect(panel.getByText(/号位胜|平局/)).toBeVisible();
  await expect(panel).toBeHidden();
});
