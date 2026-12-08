import { expect, test } from "@playwright/test";

test("大厅显示当前模式的完整特殊规则", async ({ page }) => {
  await page.goto("/");
  const rules = page.getByRole("button", { name: "模式规则" });
  for (const [mode, lastHeading] of [
    ["训练模式", "训练模式结束"],
    ["单挑模式", "单挑模式结束"],
    ["弑神模式", "弑神模式结束"],
    ["身份模式", "身份模式结束"],
    ["国战模式", "国战模式特殊玩法"],
  ]) {
    await page.getByRole("button", { name: mode, exact: true }).click();
    await rules.click();
    const dialog = page.getByRole("dialog", { name: mode });
    await expect(
      dialog.getByRole("heading", { name: lastHeading }),
    ).toBeVisible();
    if (mode === "国战模式") {
      await expect(dialog).toContainText("角色亮置后无法再暗置。");
      await dialog.getByRole("button", { name: "关闭规则" }).click();
    } else {
      await page.keyboard.press("Escape");
    }
    await expect(dialog).toBeHidden();
  }
});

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
    await expect(page.getByRole("region", { name: "卡牌区" })).toBeVisible();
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
