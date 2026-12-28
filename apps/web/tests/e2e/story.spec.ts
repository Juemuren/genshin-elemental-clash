import { expect, test } from "@playwright/test";
import { openApp } from "./app";

test("完成首关后刷新大厅仍可挑战下一关", async ({ page }) => {
  const button = (name: string) =>
    page.getByRole("button", { name, exact: true });
  async function lobby() {
    await openApp(page);
    await button("新建对局").click();
    await button("故事模式").click();
  }
  async function attack() {
    await button("摸 0 张").click();
    await page
      .getByRole("region", { name: "卡牌区" })
      .getByRole("button", { name: /元素攻击/ })
      .click();
    const use = button("使用");
    if (await use.isDisabled())
      await page.getByRole("button", { name: /选择.*木桩为目标/ }).click();
    await use.click();
  }
  await lobby();
  const next = page
    .getByRole("article")
    .filter({ hasText: "1-2" })
    .getByRole("button");
  await expect(next).toBeDisabled();
  await button("挑战").click();
  await button("目标").click();
  const tasks = page.getByRole("checkbox");
  await expect(tasks).toHaveCount(2);
  await expect(tasks.first()).not.toBeChecked();
  await expect(tasks.last()).not.toBeChecked();
  await attack();
  await expect(page.getByRole("heading", { name: "胜利" })).toBeVisible();
  await expect(tasks.first()).toBeChecked();
  await expect(tasks.last()).toBeChecked();
  await lobby();
  await expect(next).toBeEnabled();
  await next.click();
  await button("目标").click();
  await attack();
  await expect(tasks.last()).toBeChecked();
  await expect(tasks.first()).not.toBeChecked();
  await expect(page.getByText("对敌方触发蒸发反应", { exact: true })).toHaveCSS(
    "text-decoration-line",
    "line-through",
  );
});
