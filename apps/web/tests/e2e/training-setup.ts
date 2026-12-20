import type { Page } from "@playwright/test";

export async function selectTrainingCharacters(page: Page, player = "迪卢克") {
  for (const [seat, title, character] of [
    [1, "选择玩家角色", player],
    [2, "选择人机角色", "木桩"],
  ] as const) {
    await page
      .getByRole("article", { name: `${seat} 号位` })
      .getByRole("button", { name: "选择角色" })
      .click();
    const dialog = page.getByRole("dialog", { name: title });
    await dialog
      .getByRole("region", { name: "选择角色" })
      .getByRole("button")
      .filter({ hasText: character })
      .click();
    await dialog.getByRole("button", { name: "确认选角" }).click();
  }
}
