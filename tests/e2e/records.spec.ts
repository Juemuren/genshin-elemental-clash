import { expect, test } from "@playwright/test";
import { selectTrainingCharacters } from "./training-setup";

test("等待技能响应时刷新、另存、导出并重新导入", async ({ page }) => {
  const button = (name: string) =>
    page.getByRole("button", { name, exact: true });
  await page.goto("/");
  await page.getByRole("button", { name: "新建对局" }).click();
  await selectTrainingCharacters(page, "莫娜");
  await button("开始训练").click();
  const prompt = page.getByRole("heading", { name: "观星", exact: true });
  await expect(prompt).toBeVisible();
  await page.reload();
  await button("继续对局").click();
  await expect(prompt).toBeVisible();
  await button("暂停").click();
  await button("另存为手动存档").click();
  await button("保存并返回主菜单").click();
  await page.getByRole("button", { name: "新建对局" }).click();
  await button("取消").click();
  await page.getByRole("button", { name: "对局记录" }).click();
  const manual = page.getByRole("article").filter({ hasText: "手动存档" });
  const download = page.waitForEvent("download");
  await manual.getByRole("button", { name: "导出 JSON" }).click();
  const file = await download;
  await manual.getByRole("button", { name: "删除" }).click();
  await button("确认删除").click();
  const input = page.locator('input[type="file"]');
  await input.setInputFiles({
    name: "bad.json",
    mimeType: "application/json",
    buffer: Buffer.from("{}"),
  });
  await expect(page.getByRole("alert")).toBeVisible();
  await input.setInputFiles(await file.path());
  await manual.getByRole("button", { name: "读取存档" }).click();
  await button("另存并继续").click();
  await expect(prompt).toBeVisible();
  await button("跳过").click();
  await expect(button("跳过摸牌")).toBeVisible();
});
test("暂停人机后保存并恢复，结算自动归档并逐步回放", async ({ page }) => {
  const button = (name: string) =>
    page.getByRole("button", { name, exact: true });
  await page.goto("/");
  await page.getByRole("button", { name: "新建对局" }).click();
  await selectTrainingCharacters(page);
  await button("开始训练").click();
  await button("跳过摸牌").click();
  await button("结束出牌").click();
  await expect(page.getByRole("heading", { name: /等待 2/ })).toBeVisible();
  await button("暂停").click();
  await button("保存并返回主菜单").click();
  await page.reload();
  await button("继续对局").click();
  await button("跳过摸牌").click();
  await button("结束出牌").click();
  await button("投降").click();
  await button("确认投降").click();
  await button("查看回放").click();
  await button("下一步").click();
  const slider = page.getByRole("slider");
  await expect(slider).toHaveValue("1");
  await button("上一步").click();
  await expect(slider).toHaveValue("0");
  await page.getByLabel("播放速度").selectOption("4");
  await button("播放").click();
  await button("暂停").click();
  await slider.press("End");
  await expect(page.getByText("失败", { exact: true })).toBeVisible();
  await button("返回").click();
  await expect(button("查看回放")).toHaveCount(1);
  await page.reload();
  await expect(button("继续对局")).toHaveCount(0);
  await page.getByRole("button", { name: "对局记录" }).click();
  await expect(button("查看回放")).toHaveCount(1);
});

test("存储写入失败时保存退出保留当前对局", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "新建对局" }).click();
  await selectTrainingCharacters(page);
  await page.getByRole("button", { name: "开始训练" }).click();
  await page.getByRole("button", { name: "暂停", exact: true }).click();
  await page.evaluate(() => {
    Storage.prototype.setItem = () => {
      throw new DOMException("Quota", "QuotaExceededError");
    };
  });
  await page.getByRole("button", { name: "保存并返回主菜单" }).click();
  await expect(page.getByRole("alert")).toBeVisible();
  await page.getByRole("button", { name: "继续对局" }).click();
  await expect(page.getByRole("button", { name: "跳过摸牌" })).toBeVisible();
});
