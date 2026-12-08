import { expect, type Page } from "@playwright/test";

export async function assignGenerals(page: Page) {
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
  await cards.nth(first).dragTo(main);
  await cards.nth(second).dragTo(deputy);
  await expect(confirm).toBeEnabled();
}
