import { expect, test } from "@playwright/test";

for (const mode of ["单挑模式", "弑神模式", "身份模式"]) {
  test(`${mode}可以从大厅开局并操作当前座位`, async ({ page }) => {
    await page.goto("/");
    await page.getByRole("button", { name: mode, exact: true }).click();
    if (mode === "弑神模式")
      await page.getByLabel("选择角色").selectOption("巴巴托斯");
    await page.getByRole("button", { name: "开始对局", exact: true }).click();
    await page.getByRole("button", { name: "目标", exact: true }).click();
    await expect(
      page.getByRole("heading", { name: mode, exact: true }),
    ).toBeVisible();
    await page.getByRole("button", { name: "对局", exact: true }).click();
    await expect(page.getByRole("log")).toBeVisible();
    await expect(page.getByRole("region", { name: "我的手牌" })).toBeVisible();
    await expect(page.getByLabel("当前回合", { exact: true })).toHaveCount(1);
    await page.getByRole("button", { name: "跳过摸牌", exact: true }).click();
    await expect(
      page.getByRole("button", { name: "结束出牌", exact: true }),
    ).toBeVisible();
  });
}

test("国战在准备阶段亮将并领取首次亮将摸牌", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "国战模式", exact: true }).click();
  await page.getByRole("button", { name: "开始对局", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "暗将", exact: true }),
  ).toHaveCount(3);
  await page.getByRole("button", { name: "亮出双将", exact: true }).click();
  await expect(
    page.getByRole("button", { name: "跳过摸牌", exact: true }),
  ).toBeVisible();
  await expect(page.getByRole("button", { name: /^手牌 7/ })).toBeVisible();
});
