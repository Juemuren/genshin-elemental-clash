import { expect, test } from "@playwright/test";
import { openApp } from "./app";
import { selectTrainingCharacters } from "./training-setup";

test("角色牌上方的牌按权限展示，多张牌从右侧覆盖", async ({ page }) => {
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
            new URL(entry.name).pathname === "/apps/web/application/match.ts",
        )?.name ?? "/apps/web/application/match.ts";
    const { useMatch }: typeof import("../../application/match") = await import(
      path
    );
    const game = useMatch.getState().game;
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
    useMatch.setState({ game: { ...game, fighters } });
  });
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
  expect(
    await cards.evaluateAll(
      (nodes) =>
        !!nodes[0] &&
        !!nodes[1] &&
        nodes[1].getBoundingClientRect().left <
          nodes[0].getBoundingClientRect().right,
    ),
  ).toBe(true);
  await cards.last().hover();
  await expect(dialog.getByRole("tooltip")).toContainText("闪避");
  await page.keyboard.press("Escape");
  await expect(dialog).toHaveCount(0);
});
