import { expect, test } from "@playwright/test";
import { openApp, reloadApp } from "./app";
import { enableControls } from "./controls";
import { expectWithin, screenBox } from "./geometry";
import {
  selectTrainingCharacters,
  setSeed,
  startTrainingFromLobby,
} from "./training-setup";

test("进行中的对局可以继续或确认返回大厅", async ({ page }) => {
  await openApp(page);
  await page.getByRole("button", { name: "新建对局" }).click();
  await selectTrainingCharacters(page);
  const start = page.getByRole("button", { name: "开始训练" });
  await start.click();
  const pause = page.getByRole("button", { name: "暂停", exact: true });
  await expect(
    page.getByRole("button", { name: "返回", exact: true }),
  ).toHaveCount(0);
  const confirm = page.getByRole("button", { name: "放弃本局" });
  await pause.click();
  await page.getByRole("button", { name: "继续对局" }).click();
  await expect(confirm).toHaveCount(0);
  await pause.click();
  await confirm.click();
  await expect(start).toBeVisible();
});

test("结算后再来一局保留训练配置并重新进入首轮", async ({ page }) => {
  const button = (name: string) =>
    page.getByRole("button", { name, exact: true });
  await openApp(page);
  await page.getByRole("button", { name: "新建对局" }).click();
  await startTrainingFromLobby(page);
  for (let round = 1; round < 3; round++) {
    await button("摸 0 张").click();
    await button("结束出牌").click();
    await button("确认").click();
  }
  await button("投降").click();
  await button("确认投降").click();
  await button("再来一局").click();
  await expect(button("黎明")).toBeVisible();
  await expect(button("摸 0 张")).toBeVisible();
  await expect(button("再来一局")).toHaveCount(0);
  await expect(button("投降")).toHaveCount(0);
});

test("在浏览器中选择角色、发动技能、出牌并完成对局", async ({ page }) => {
  await enableControls(page);
  await setSeed(page, 422);
  await openApp(page);
  await page.getByRole("button", { name: "新建对局" }).click();
  await selectTrainingCharacters(page, "莫娜");
  await page.getByRole("button", { name: "开始训练" }).click();
  await expect(
    page.getByRole("heading", { name: "观星", exact: true }),
  ).toBeVisible();
  await expect(page.getByRole("region", { name: "展示牌" })).toHaveCount(0);
  await page
    .locator('[data-guide="controls"]')
    .getByRole("button", { name: "观星", exact: true })
    .click();
  await expect(page.getByRole("heading", { name: "发动观星" })).toBeVisible();
  await page.getByRole("button", { name: "发动观星", exact: true }).click();
  const preview = page.getByRole("region", { name: "展示牌" });
  await expect(
    preview.getByRole("button", { name: "置于牌堆顶操作提示" }),
  ).toHaveAccessibleDescription("编号最小的牌位于牌堆顶。");
  const candidates = preview
    .getByRole("region", { name: "牌堆顶 · 待分配" })
    .getByRole("button");
  await candidates.first().click();
  await candidates.first().click();
  await expect(
    preview.getByRole("button", { name: "置于牌堆顶 · 2" }),
  ).toBeVisible();
  const confirmOrder = preview.getByRole("button", { name: "确认分配" });
  await confirmOrder.click();
  await expect(preview).toHaveCount(0);
  await expect(page.getByRole("log")).toContainText(
    "【一号位 · 莫娜】发动【观星】",
  );
  await page.getByRole("button", { name: "摸 0 张" }).click();
  const attack = page
    .getByRole("region", { name: "卡牌区" })
    .getByRole("button", { name: /普通攻击|元素攻击/ })
    .first();
  const dummyHp = page.getByRole("img", { name: /^木桩 HP/ });
  const useCard = page.getByRole("button", { name: "使用", exact: true });
  const target = page.getByRole("button", { name: "选择木桩为目标" });
  await page.locator("[data-fighter]").filter({ hasText: "莫娜" }).hover();
  await expect(page.getByRole("tooltip")).toContainText("观星");
  await page.locator("[data-fighter]").filter({ hasText: "木桩" }).hover();
  await expect(page.getByRole("tooltip")).toContainText("束手");
  await expect(attack).toContainText(/Cost \d/);
  await attack.hover();
  await expect(page.getByRole("tooltip")).toContainText(/Cost \d/);
  const cardBox = await screenBox(attack, "手牌或提示不可见");
  const tipBox = await screenBox(page.getByRole("tooltip"), "手牌或提示不可见");
  expect(tipBox.left).toBeLessThan(cardBox.right);
  expect(tipBox.right).toBeGreaterThan(cardBox.left);
  expectWithin(cardBox.top, tipBox.bottom, 20);
  await attack.click();
  await expect(attack).toHaveAttribute("aria-pressed", "true");
  await expect(target).toHaveAttribute("aria-pressed", "true");
  await expect(useCard).toBeEnabled();
  await expect(dummyHp).toHaveAccessibleName("木桩 HP 100 / 100");
  await expect(
    page.getByRole("button", { name: "选择莫娜为目标" }),
  ).toHaveCount(0);
  await page.getByRole("button", { name: "取消选择" }).click();
  await expect(attack).toBeEnabled();
  await expect(dummyHp).toHaveAccessibleName("木桩 HP 100 / 100");
  const settings = page.getByRole("button", { name: "设置", exact: true });
  await settings.click();
  await page.getByRole("tab", { name: "操作" }).click();
  const autoSelect = page.getByRole("checkbox", { name: "自动选择目标" });
  await expect(autoSelect).toBeChecked();
  await autoSelect.uncheck();
  await page
    .getByRole("dialog", { name: "设置" })
    .getByRole("button", { name: "关闭" })
    .click();
  await attack.click();
  await expect(target).toHaveAttribute("aria-pressed", "false");
  await expect(useCard).toBeDisabled();
  const pendingColor = await useCard.evaluate(
    (button) => getComputedStyle(button).backgroundColor,
  );
  await target.click();
  await expect(useCard).toBeEnabled();
  await expect(useCard).not.toHaveCSS("background-color", pendingColor);
  await useCard.click();
  await expect(dummyHp).toHaveAccessibleName("木桩 HP 99 / 100");
  await expect(page.getByRole("log")).toContainText(
    "【一号位 · 莫娜】对【二号位 · 木桩】使用",
  );
  const log = page.getByRole("log");
  await log.getByText("【二号位 · 木桩】", { exact: true }).last().hover();
  await expect(page.getByRole("tooltip")).toContainText("束手");
  await log.getByText("【观星】", { exact: true }).last().hover();
  await expect(page.getByRole("tooltip")).toContainText("观星");
  await page.getByRole("button", { name: "结束出牌" }).click();
  await page.keyboard.press("Enter");
  await expect(
    page.getByRole("heading", { name: "等待 2 号位行动…" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "跳过", exact: true }).click();
  await page.getByRole("button", { name: "摸 0 张" }).click();
  await page.getByRole("button", { name: "结束出牌" }).click();
  await page.getByRole("button", { name: "确认", exact: true }).click();
  await page.getByRole("button", { name: "投降", exact: true }).click();
  await page.getByRole("button", { name: "确认投降" }).click();
  await expect(page.locator("section[role=status]")).toContainText("失败");
  await expect(page.locator("section[role=status]")).toContainText("莫娜投降");
  await expect(page.getByRole("log")).toContainText(
    "【一号位 · 莫娜】投降，本局失败",
  );
  await page.getByRole("button", { name: "返回" }).click();
  await expect(page.getByRole("button", { name: "开始训练" })).toBeVisible();
  await reloadApp(page);
  await settings.click();
  await page.getByRole("tab", { name: "操作" }).click();
  await expect(autoSelect).not.toBeChecked();
});

test("自动选中技能的唯一目标并保留确认", async ({ page }) => {
  await openApp(page);
  await page.getByRole("button", { name: "新建对局" }).click();
  await selectTrainingCharacters(page, "摩拉克斯");
  await page.getByRole("button", { name: "开始训练" }).click();
  await page.getByRole("button", { name: "摸 0 张", exact: true }).click();
  await page.getByRole("button", { name: "天星", exact: true }).click();
  const target = page.getByRole("button", { name: "选择木桩为目标" });
  const confirm = page.getByRole("button", { name: "发动天星", exact: true });
  await expect(target).toHaveAttribute("aria-pressed", "true");
  const settings = page.getByRole("button", { name: "设置", exact: true });
  await settings.click();
  await page.getByRole("tab", { name: "操作" }).click();
  await page.getByRole("checkbox", { name: "自动选择目标" }).uncheck();
  await page
    .getByRole("dialog", { name: "设置" })
    .getByRole("button", { name: "关闭" })
    .click();
  await expect(target).toHaveAttribute("aria-pressed", "false");
  await expect(confirm).toBeDisabled();
  await target.click();
  const dummyHp = page.getByRole("img", { name: /^木桩 HP/ });
  await expect(dummyHp).toHaveAccessibleName("木桩 HP 100 / 100");
  await confirm.click();
  await expect(dummyHp).toHaveAccessibleName("木桩 HP 99 / 100");
});
