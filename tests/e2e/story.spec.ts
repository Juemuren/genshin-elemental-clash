import { expect, test } from "@playwright/test";

test("完成首关后刷新大厅仍可挑战下一关", async ({ page }) => {
  const button = (name: string) =>
    page.getByRole("button", { name, exact: true });
  async function lobby() {
    await page.goto("/");
    await button("新建对局").click();
    await button("故事模式").click();
  }
  await lobby();
  const next = page
    .getByRole("article")
    .filter({ hasText: "1-2" })
    .getByRole("button");
  await expect(next).toBeDisabled();
  await button("挑战").click();
  await button("跳过摸牌").click();
  await page
    .getByRole("region", { name: "卡牌区" })
    .getByRole("button", { name: /元素攻击/ })
    .click();
  const use = button("使用");
  if (await use.isDisabled())
    await page.getByRole("button", { name: /选择.*木桩为目标/ }).click();
  await use.click();
  await expect(page.getByRole("heading", { name: "胜利" })).toBeVisible();
  await lobby();
  await expect(next).toBeEnabled();
  await next.click();
  await expect(button("跳过摸牌")).toBeVisible();
});
