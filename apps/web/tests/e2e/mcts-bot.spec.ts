import { expect, test } from "@playwright/test";
import { openApp, reloadApp } from "./app";

test("独立配置 MCTS，在单挑中搜索并在禁用后续局", async ({ page }) => {
  const button = (name: string) =>
    page.getByRole("button", { name, exact: true });
  const settings = async () => {
    await button("设置").click();
    await page.getByRole("tab", { name: "人机" }).click();
  };
  const mcts = page.getByRole("checkbox", { name: "MCTS", exact: true });
  const llm = page.getByRole("checkbox", { name: "LLM", exact: true });
  const logs: string[] = [];
  page.on("console", (msg) => {
    if (msg.text().includes("MCTS")) logs.push(msg.text());
  });
  await openApp(page);
  await settings();
  await expect(page.getByText("高级人机", { exact: true })).toHaveCount(0);
  const help = button("MCTS 说明");
  await help.click();
  await expect(page.getByRole("tooltip")).toContainText("仅支持单挑模式");
  await help.click();
  await llm.check();
  await mcts.check();
  await button("配置 MCTS").click();
  const depth = page.getByRole("combobox", { name: "搜索深度" });
  await depth.click();
  await page.getByRole("option", { name: "8", exact: true }).click();
  await reloadApp(page);
  await settings();
  await expect(llm).toBeChecked();
  await expect(mcts).toBeChecked();
  await button("配置 MCTS").click();
  await expect(depth).toContainText("8");
  await button("恢复默认").click();
  await expect(depth).toContainText("5");
  await page.keyboard.press("Escape");
  await page.keyboard.press("Escape");
  await button("新建对局").click();
  await button("切换人机").click();
  await expect(button("MCTS 人机")).toHaveCount(0);
  await page.keyboard.press("Escape");
  await button("单挑模式").click();
  await page.getByRole("combobox", { name: "操控座位" }).click();
  await page.getByRole("option", { name: "2 号位" }).click();
  await button("填满人机").click();
  await button("MCTS 人机").click();
  await button("开始对局").click();
  await page
    .getByRole("region", { name: "选择角色" })
    .getByRole("button")
    .first()
    .click();
  await button("确认选角").click();
  await expect
    .poll(() => logs.join(" "), { timeout: 15000 })
    .toContain("[MCTS] search");
  await button("暂停").click();
  await button("自动存档并返回主菜单").click();
  await settings();
  await mcts.uncheck();
  await expect(llm).toBeChecked();
  await page.keyboard.press("Escape");
  await button("继续对局").click();
  await button("改用基础人机").click();
  await expect(button("暂停")).toBeVisible();
});
