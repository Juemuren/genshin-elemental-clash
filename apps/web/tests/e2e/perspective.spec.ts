import { expect, test } from "@playwright/test";
import { openApp } from "./app";
import { selectTrainingCharacters } from "./training-setup";

test("切换可控座位后不重播已结束的事件", async ({ page }) => {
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
    void matchStore.getState().start(
      {
        mode: "弑神模式",
        seed: 42,
        setup: {
          座位: [
            { character: "琴", local: false },
            { character: "迪卢克", local: true },
            { character: "七七", local: false },
            { character: "莫娜", local: true },
          ],
        },
      },
      {
        0: () =>
          new Promise(() => {
            matchStore.setState({
              events: [
                {
                  id: 1,
                  message: {
                    kind: "skillActivated",
                    character: { seat: 1, id: "迪卢克" },
                    skill: "黎明",
                  },
                  seats: [1],
                },
              ],
            });
          }),
      },
    );
  });
  const broadcast = page.locator('[data-guide="center"] [aria-live="polite"]');
  const effect = page
    .locator("span[data-back=false]")
    .filter({ hasText: "黎明" });
  await expect(effect).toBeVisible();
  await expect(broadcast).toBeVisible();
  await expect(broadcast).toHaveCount(0);
  await expect(effect).toHaveCount(0);
  const button = (seat: number) =>
    page
      .locator('[data-guide="controls"]')
      .getByRole("button", { name: new RegExp(`${seat} 号位`) });
  await button(4).click();
  await expect(button(4)).toBeDisabled();
  // 切换后立即检查，避免自动重试掩盖一次完整的重播。
  expect(await broadcast.count()).toBe(0);
  expect(await effect.count()).toBe(0);
});
