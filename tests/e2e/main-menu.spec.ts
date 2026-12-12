import { expect, test } from "@playwright/test";

test("主菜单进入大厅，返回后保留模式选择", async ({ page }) => {
  await page.goto("/");
  const start = page.getByRole("button", { name: "新建对局" });
  const duel = page.getByRole("button", { name: "单挑模式", exact: true });
  await expect(duel).toBeHidden();
  await start.click();
  await duel.click();
  await page.getByRole("button", { name: "返回主菜单" }).click();
  await expect(duel).toBeHidden();
  await start.click();
  await expect(duel).toHaveAttribute("aria-pressed", "true");
});
