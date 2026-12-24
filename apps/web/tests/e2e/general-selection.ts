import { expect, type Page } from "@playwright/test";

export async function assignGenerals(
  page: Page,
  method: "drag" | "tap" = "drag",
) {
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
  }
  await expect(confirm).toBeEnabled();
}
