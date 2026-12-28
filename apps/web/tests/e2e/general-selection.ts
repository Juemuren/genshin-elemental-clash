import { expect, type Page } from "@playwright/test";
import { screenBox, tolerance } from "./geometry";

export async function assignGenerals(
  page: Page,
  method: "drag" | "tap" = "drag",
) {
  const help = page.getByRole("button", { name: "国战选角说明" });
  if (method === "tap") await help.tap();
  else await help.hover();
  const tip = page
    .getByRole("tooltip")
    .filter({ hasText: "主将和副将必须属于同一势力" });
  await expect(tip).toBeVisible();
  const box = await screenBox(tip);
  const { width, height } = await page.evaluate(() => ({
    width: innerWidth,
    height: innerHeight,
  }));
  const margin = Math.min(
    box.left,
    box.top,
    width - box.right,
    height - box.bottom,
  );
  expect(margin).toBeGreaterThan(8 - tolerance.contract);
  if (method === "tap") await help.tap();
  else await page.mouse.move(0, 0);
  await expect(tip).toBeHidden();
  const cards = page
    .getByRole("region", { name: "选择角色" })
    .getByRole("button");
  const factions = await cards.evaluateAll((buttons) =>
    buttons.map((button) => button.querySelector("span")?.textContent),
  );
  const first = factions.findIndex(
    (faction, index) => factions.indexOf(faction) !== index,
  );
  expect(first).toBeGreaterThan(0);
  const second = factions.indexOf(factions[first]);
  const confirm = page.getByRole("button", { name: "确认选角" });
  const main = page.getByRole("button", { name: "主将", exact: true });
  const deputy = page.getByRole("button", { name: "副将", exact: true });
  for (const [card, slot] of [
    [cards.nth(first), main],
    [cards.nth(second), deputy],
  ] as const) {
    if (method === "tap") {
      await card.tap();
      const backToList = page.getByRole("button", { name: "返回角色列表" });
      if (await backToList.isVisible()) await backToList.tap();
      await expect(slot).toBeInViewport({ ratio: 0.99 });
      await slot.tap();
    } else await card.dragTo(slot);
    if (slot === main) {
      for (const [index, faction] of factions.entries()) {
        await expect(cards.nth(index)).toBeEnabled({
          enabled: faction === factions[first],
        });
      }
    }
  }
  await expect(confirm).toBeEnabled();
}
