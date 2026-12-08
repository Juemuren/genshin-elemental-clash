import { expect, test } from "@playwright/test";
import { assignGenerals } from "./general-selection";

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

test("训练需要分别选择玩家与无为人机的角色", async ({ page }) => {
  await page.goto("/");
  const seats = page.getByRole("region", { name: "房间座位" });
  await expect(seats.getByRole("article")).toHaveCount(2);
  await expect(seats.getByText("无为人机", { exact: true })).toBeVisible();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  const start = page.getByRole("button", { name: "开始训练" });
  await expect(start).toBeDisabled();
  await seats
    .getByRole("article", { name: "2 号位" })
    .getByRole("button", { name: "选择角色" })
    .click();
  const bot = page.getByRole("dialog", { name: "选择机关角色" });
  const candidates = bot
    .getByRole("region", { name: "选择角色" })
    .getByRole("button");
  await expect(candidates).toHaveCount(1);
  await expect(candidates).toContainText("木桩");
  await candidates.click();
  await bot.getByRole("button", { name: "确认选角" }).click();
  await expect(start).toBeDisabled();
});

test("普通房间可添加与移除无为人机", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "单挑模式", exact: true }).click();
  const seats = page.getByRole("region", { name: "房间座位" });
  await expect(seats.getByRole("article")).toHaveCount(2);
  const start = page.getByRole("button", { name: "开始对局" });
  await expect(start).toBeDisabled();
  await seats.getByRole("button", { name: "添加无为人机" }).click();
  await expect(seats.getByText("无为人机", { exact: true })).toBeVisible();
  await expect(start).toBeEnabled();
  await seats.getByRole("button", { name: "移除人机" }).click();
  await expect(start).toBeDisabled();
  await page.getByRole("button", { name: "身份模式", exact: true }).click();
  await expect(seats.getByRole("article")).toHaveCount(3);
  await page.getByLabel("玩家人数").selectOption("8");
  await expect(seats.getByRole("article")).toHaveCount(8);
});

test("大厅和开局选角固定在画布内，八人房的操作始终可见", async ({ page }) => {
  await page.setViewportSize({ width: 960, height: 720 });
  await page.addInitScript(() => localStorage.setItem("display-ratio", "4:3"));
  await page.goto("/");
  const scene = page.locator("main > section:visible");
  await expect(scene).toHaveCSS("overflow", "clip");
  await page.getByRole("button", { name: "国战模式", exact: true }).click();
  await page.getByLabel("玩家人数").selectOption("8");
  const lastSeat = page.getByRole("article", { name: "8 号位" });
  const start = page.getByRole("button", { name: "开始对局" });
  await expect(lastSeat).toBeInViewport({ ratio: 1 });
  await expect(start).toBeInViewport({ ratio: 1 });
  await page.getByRole("button", { name: "填满人机" }).click();
  await start.click();
  await expect(scene).toHaveCSS("overflow", "clip");
  const confirm = page.getByRole("button", { name: "确认选角" });
  await expect(confirm).toBeInViewport({ ratio: 1 });
  await assignGenerals(page);
  await confirm.click();
});

for (const mode of ["单挑模式", "弑神模式", "身份模式"]) {
  test(`${mode}可以从大厅开局并操作当前座位`, async ({ page }) => {
    await page.goto("/");
    await page.getByRole("button", { name: mode, exact: true }).click();
    await expect(page.getByRole("region", { name: "选择角色" })).toHaveCount(0);
    await page.getByRole("button", { name: "填满人机" }).click();
    await page.getByRole("button", { name: "开始对局", exact: true }).click();
    const candidates = page
      .getByRole("region", { name: "选择角色" })
      .getByRole("button");
    if (mode === "单挑模式") await expect(candidates).toHaveCount(8);
    if (mode === "弑神模式") await expect(candidates).toHaveCount(5);
    await expect(candidates.first()).toContainText(/\d+ HP · \d+ AP/);
    const confirm = page.getByRole("button", { name: "确认选角" });
    if (mode === "弑神模式") {
      await candidates.filter({ hasText: "摩拉克斯" }).click();
      await expect(confirm).toBeInViewport({ ratio: 1 });
      await candidates.filter({ hasText: "巴巴托斯" }).click();
    } else {
      await candidates.last().click();
    }
    await confirm.click();
    await page.getByRole("button", { name: "目标", exact: true }).click();
    await expect(
      page.getByRole("heading", { name: mode, exact: true }),
    ).toBeVisible();
    await page.getByRole("button", { name: "对局", exact: true }).click();
    await expect(page.getByRole("log")).toBeVisible();
    await expect(page.getByRole("region", { name: "卡牌区" })).toBeVisible();
    await expect(page.getByLabel("当前回合", { exact: true })).toHaveCount(1);
    const draw = page.getByRole("button", { name: "跳过摸牌", exact: true });
    const skipSkill = page.getByRole("button", { name: "跳过", exact: true });
    await expect(draw.or(skipSkill).first()).toBeVisible();
    if (await skipSkill.isVisible()) await skipSkill.click();
    await draw.click();
    await expect(
      page.getByRole("button", { name: "结束出牌", exact: true }),
    ).toBeVisible();
  });
}

test("国战在准备阶段亮将并领取首次亮将摸牌", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "国战模式", exact: true }).click();
  await page.getByRole("button", { name: "填满人机" }).click();
  await page.getByRole("button", { name: "开始对局", exact: true }).click();
  await expect(
    page.getByRole("region", { name: "选择角色" }).getByRole("button"),
  ).toHaveCount(5);
  await assignGenerals(page);
  await page.getByRole("button", { name: "确认选角" }).click();
  await expect(
    page.getByRole("heading", { name: "暗将", exact: true }),
  ).toHaveCount(3);
  await page.getByRole("button", { name: "亮出双将", exact: true }).click();
  await expect(page.getByRole("log")).toContainText("摸了 3 张牌");
  await expect(page.getByRole("button", { name: /^手牌 7/ })).toBeVisible();
});
