import type { Page } from "@playwright/test";

export async function selectTrainingCharacters(page: Page, player = "迪卢克") {
  await page
    .getByRole("article", { name: "1 号位" })
    .getByRole("button", { name: "选择角色" })
    .click();
  const dialog = page.getByRole("dialog", { name: "选择玩家角色" });
  await dialog
    .getByRole("region", { name: "选择角色" })
    .getByRole("button")
    .filter({ hasText: player })
    .click();
  await dialog.getByRole("button", { name: "确认选角" }).click();
}
