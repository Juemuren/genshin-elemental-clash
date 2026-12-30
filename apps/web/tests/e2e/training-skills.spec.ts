import { expect, test } from "@playwright/test";
import { openApp } from "./app";
import { controller } from "./controls";
import { screenBox } from "./geometry";
import { selectTrainingCharacters, setSeed } from "./training-setup";

test("同组选牌和指定目标可按任意顺序完成", async ({ page }) => {
  await setSeed(page, 7);
  await openApp(page);
  await page.getByRole("button", { name: "新建对局" }).click();
  await selectTrainingCharacters(page, "公子");
  await page.getByRole("button", { name: "开始训练" }).click();
  const controls = page.locator('[data-guide="controls"]');
  await controls.getByRole("button", { name: "邪眼", exact: true }).click();
  await expect(
    controls.getByRole("button", { name: "发动邪眼" }),
  ).toBeEnabled();
  await controls.getByRole("button", { name: "取消选择" }).click();
  await page
    .locator('[data-guide="fighter"]')
    .getByRole("button", { name: "邪眼", exact: true })
    .click();
  await controls.getByRole("button", { name: "发动邪眼" }).click();
  await page.getByRole("button", { name: "摸 0 张" }).click();
  const settings = page.getByRole("button", { name: "设置", exact: true });
  await settings.click();
  await page.getByRole("tab", { name: "操作" }).click();
  await page.getByRole("checkbox", { name: "自动选择目标" }).uncheck();
  await page
    .getByRole("dialog", { name: "设置" })
    .getByRole("button", { name: "关闭" })
    .click();
  await page.getByRole("button", { name: "游鲸", exact: true }).click();
  const confirm = controls.getByRole("button", {
    name: "发动游鲸",
    exact: true,
  });
  const target = page.getByRole("button", { name: "选择木桩为目标" });
  const hand = page.getByRole("region", { name: "卡牌区" });
  const enabled = hand.locator(
    'button[aria-disabled="false"][aria-pressed="false"]',
  );
  await expect(enabled).toHaveCount(4);
  await enabled.first().click();
  await expect(enabled).toHaveCount(1);
  await enabled.first().click();
  await expect(confirm).toBeDisabled();
  await target.click();
  await expect(confirm).toBeEnabled();
  await hand.getByRole("button", { pressed: true }).first().click();
  await expect(confirm).toBeDisabled();
  await hand.getByRole("button", { pressed: true }).first().click();
  await expect(enabled).toHaveCount(4);
  await enabled.last().click();
  await enabled.first().click();
  await confirm.click();
  await expect(page.getByRole("log")).toContainText(
    "【一号位 · 公子】发动【游鲸】",
  );
});

test("技能消耗预览在手柄、鼠标和原生焦点间保持一致", async ({ page }) => {
  const key = await controller(page, "gamepad");
  await setSeed(page, 7);
  await openApp(page);
  await page.getByRole("button", { name: "新建对局" }).click();
  await selectTrainingCharacters(page);
  await page.getByRole("button", { name: "开始训练" }).click();
  await page.getByRole("button", { name: "黎明", exact: true }).click();
  await key("ArrowRight", 15);
  await key("ArrowLeft", 14);
  const tip = page.getByRole("tooltip");
  const one = page.getByRole("button", { name: "1 AP", exact: true });
  await expect(tip).toHaveText("消耗 1 AP，剩余 5 AP");
  const bounds = await screenBox(tip, "未显示预览或操作区");
  const panel = await screenBox(
    page.locator('[data-guide="controls"]'),
    "未显示预览或操作区",
  );
  expect(bounds.bottom).toBeLessThanOrEqual(panel.top);
  await key("ArrowRight", 15);
  await expect(tip).toHaveText("消耗 2 AP，剩余 4 AP");
  await one.hover();
  await expect(tip).toHaveText("消耗 1 AP，剩余 5 AP");
  await page.mouse.move(0, 0);
  await expect(tip).toHaveText("消耗 2 AP，剩余 4 AP");
  await page.keyboard.press("Tab");
  await one.focus();
  await expect(tip).toHaveText("消耗 1 AP，剩余 5 AP");
  await expect(one).toHaveAttribute("aria-pressed", "false");
  await expect(
    page.getByRole("button", { name: "确认", exact: true }),
  ).toBeDisabled();
});
