import { expect, test } from "@playwright/test";
import { openApp, reloadApp } from "./app";
import { enableControls } from "./controls";
import { screenBox, screenPoint } from "./geometry";
import {
  expectHintRow,
  expectInVisibleArea,
  expectTouchTarget,
  renderedTypography,
} from "./panel-layout";
import { selectTrainingCharacters } from "./training-setup";

test("设置写入超出配额时说明原因，当前页面仍使用新设置", async ({ page }) => {
  await openApp(page);
  const settings = page.getByRole("button", { name: "设置", exact: true });
  const autoSelect = page.getByRole("checkbox", { name: "自动选择目标" });
  const controls = page.getByRole("tab", { name: "操作" });
  await settings.click();
  await controls.click();
  await page.evaluate(() => {
    Storage.prototype.setItem = () => {
      throw new DOMException("Quota", "QuotaExceededError");
    };
  });
  await autoSelect.uncheck();
  await expect(autoSelect).not.toBeChecked();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("alert")).toContainText(
    /存储空间不足.*设置.*刷新/,
  );
  await reloadApp(page);
  await settings.click();
  await controls.click();
  await expect(autoSelect).toBeChecked();
});

test("等待技能响应时刷新、另存、导出并重新导入", async ({ page }) => {
  const button = (name: string) =>
    page.getByRole("button", { name, exact: true });
  await openApp(page);
  await page.getByRole("button", { name: "新建对局" }).click();
  await selectTrainingCharacters(page, "莫娜");
  await button("开始训练").click();
  const prompt = page.getByRole("heading", { name: "观星", exact: true });
  await expect(prompt).toBeVisible();
  await reloadApp(page);
  await button("继续对局").click();
  await expect(prompt).toBeVisible();
  await button("暂停").click();
  await button("手动存档").click();
  await page.getByLabel("存档名称").fill("观星前");
  await button("新建存档").click();
  await button("自动存档并返回主菜单").click();
  await page.getByRole("button", { name: "新建对局" }).click();
  await button("取消").click();
  await page.getByRole("button", { name: "对局记录" }).click();
  const manual = page.getByRole("article").filter({ hasText: "手动存档" });
  const download = page.waitForEvent("download");
  await manual.getByRole("button", { name: "导出" }).click();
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
  await manual.getByRole("button", { name: "读取" }).click();
  await button("另存").click();
  await expect(prompt).toBeVisible();
  await button("跳过").click();
  await expect(button("摸 0 张")).toBeVisible();
});
test("暂停人机后保存并恢复，结算自动归档并逐步回放", async ({ page }) => {
  const button = (name: string) =>
    page.getByRole("button", { name, exact: true });
  await enableControls(page);
  await openApp(page);
  await page.getByRole("button", { name: "新建对局" }).click();
  await selectTrainingCharacters(page);
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await button("开始训练").click();
  await button("黎明").click();
  await button("1 AP").click();
  await button("确认").click();
  const source = page
    .getByRole("region", { name: "牌堆顶 · 待分配" })
    .getByRole("button");
  await source.first().click();
  await source.first().click();
  await button("确认分配").click();
  await expect(button("结束出牌")).toBeVisible();
  await reloadApp(page);
  await button("继续对局").click();
  await expect(button("结束出牌")).toBeVisible();
  expect(await page.locator('[data-guide="center"] [aria-live]').count()).toBe(
    0,
  );
  expect(await page.locator("span[data-back]").count()).toBe(0);
  await button("结束出牌").click();
  await page.getByRole("button", { name: "确认", exact: true }).click();
  await expect(page.getByRole("heading", { name: /等待 2/ })).toBeVisible();
  await button("暂停").click();
  await button("自动存档并返回主菜单").click();
  await reloadApp(page);
  await page.setViewportSize({ width: 568, height: 320 });
  const summary = button("继续对局").locator("small span");
  await summary.evaluate((el) => {
    el.textContent = "国战模式 · 第 123456 轮 · 等待其它玩家响应";
  });
  await expectInVisibleArea(button("继续对局"), "存档摘要");
  await expectInVisibleArea(button("对局记录"), "有自动存档时的末项");
  await button("继续对局").click();
  await button("摸 0 张").click();
  await button("结束出牌").click();
  await page.getByRole("button", { name: "确认", exact: true }).click();
  await button("投降").click();
  await button("确认投降").click();
  await page.keyboard.press("Tab");
  await expectHintRow(page.locator("main"));
  await expect(page.locator("[data-command-hints]")).not.toContainText(
    "切换区域",
  );
  await button("查看回放").click();
  await expectInVisibleArea(button("下一步"), "回放操作");
  await expectInVisibleArea(
    page.getByRole("combobox", { name: "播放速度" }),
    "播放速度",
  );
  await button("下一步").click();
  const slider = page.getByRole("slider");
  await expect(slider).toHaveValue("1");
  await button("上一步").click();
  await expect(slider).toHaveValue("0");
  await page.getByRole("combobox", { name: "播放速度" }).click();
  await page.getByRole("option", { name: "4×", exact: true }).click();
  await button("播放").click();
  await expect(slider).not.toHaveValue("0");
  await button("暂停").click();
  await page.setViewportSize({ width: 1280, height: 720 });
  // 等待舞台完成缩放，再读取进度条的拖动坐标。
  await expect(page.locator("main")).toHaveCSS("--stage-scale", "1");
  const box = await screenBox(slider, "未显示进度条");
  const start = screenPoint(box);
  const end = screenPoint(box, 1);
  await page.mouse.move(start.x, start.y);
  await page.mouse.down();
  await page.mouse.move(end.x, end.y, {
    steps: 8,
  });
  await page.mouse.up();
  await expect(page.getByText("失败", { exact: true })).toBeVisible();
  await expect(button("再来一局")).toHaveCount(0);
  await button("返回").click();
  await expect(button("查看回放")).toHaveCount(1);
  await reloadApp(page);
  await expect(button("继续对局")).toHaveCount(0);
  await page.getByRole("button", { name: "对局记录" }).click();
  await expect(button("查看回放")).toHaveCount(1);
  await button("查看回放").click();
  await button("下一步").click();
  await expect(slider).toHaveValue("1");
  expect(errors).toEqual([]);
});

test("存储写入失败时保存退出保留当前对局", async ({ page }) => {
  await openApp(page);
  await page.getByRole("button", { name: "新建对局" }).click();
  await selectTrainingCharacters(page);
  await page.getByRole("button", { name: "开始训练" }).click();
  await page.getByRole("button", { name: "暂停", exact: true }).click();
  await page.evaluate(() => {
    Storage.prototype.setItem = () => {
      throw new DOMException("Quota", "QuotaExceededError");
    };
  });
  await page.getByRole("button", { name: "自动存档并返回主菜单" }).click();
  await expect(page.getByRole("alert")).toContainText(
    /存储空间不足.*自动存档失败/,
  );
  await expect(page.getByRole("button", { name: "导出备份" })).toBeVisible();
  await page.getByRole("button", { name: "继续对局" }).click();
  await expect(page.getByRole("button", { name: "摸 0 张" })).toBeVisible();
});

test("普通记录被隔离后可从提示直接查看异常记录", async ({ page }) => {
  await page.addInitScript(() =>
    localStorage.setItem("clash:records:manual", "broken"),
  );
  await openApp(page);
  const alert = page.getByRole("alert");
  await expect(alert).toContainText("部分记录无法读取");
  await alert.getByRole("button", { name: "查看异常记录" }).click();
  await expect(alert).toHaveCount(0);
  await expect(
    page.getByRole("button", { name: /异常记录/, pressed: true }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "导出", exact: true }),
  ).toBeVisible();
});

test("隔离损坏的自动存档，刷新不再重复报错，保留手动存档及原件", async ({
  page,
}) => {
  const button = (name: string) =>
    page.getByRole("button", { name, exact: true });
  await openApp(page);
  await page.getByRole("button", { name: "新建对局" }).click();
  await selectTrainingCharacters(page);
  await button("开始训练").click();
  await button("暂停").click();
  await button("手动存档").click();
  await page.getByLabel("存档名称").fill("第一轮");
  await button("新建存档").click();
  await button("继续对局").click();
  await button("摸 0 张").click();
  await button("暂停").click();
  await button("手动存档").click();
  await page.getByRole("combobox", { name: "存档位置" }).click();
  await page.getByRole("option").nth(1).click();
  await button("确认覆盖").click();
  await page.evaluate(() =>
    localStorage.setItem("clash:records:auto", "broken"),
  );
  await reloadApp(page);
  await expect(page.getByRole("alert")).toContainText("自动存档无法读取");
  await page
    .getByRole("alert")
    .getByRole("button", { name: "查看异常记录" })
    .click();
  await expect(page.getByRole("alert")).toHaveCount(0);
  await expect(
    page.getByRole("button", { name: /异常记录/, pressed: true }),
  ).toBeVisible();
  await expect(button("导出")).toBeVisible();
  await reloadApp(page);
  await page.getByRole("button", { name: "对局记录" }).click();
  await expect(page.getByRole("alert")).toHaveCount(0);
  await expect(page.getByRole("article")).toHaveCount(1);
  await expect(page.getByRole("article")).toContainText("第一轮");
  await button("改名").click();
  await page.getByLabel("存档名称").fill("出牌前");
  await button("确定").click();
  await page.getByRole("button", { name: /异常记录/ }).click();
  const download = page.waitForEvent("download");
  await button("导出").click();
  const stream = await (await download).createReadStream();
  let text = "";
  for await (const data of stream) text += data;
  expect(text).toBe("broken");
  await button("删除").click();
  await button("确认删除").click();
  await expect(page.getByRole("article")).toContainText("出牌前");
  await button("读取").click();
  await expect(button("结束出牌")).toBeVisible();
});

test("空间不足时保留无法隔离的原件，阻止自动覆盖并允许导出本局", async ({
  page,
}) => {
  const button = (name: string) =>
    page.getByRole("button", { name, exact: true });
  await openApp(page);
  await page.evaluate(() => localStorage.setItem("clash:records:auto", "old"));
  await page.addInitScript(() => {
    const set = Storage.prototype.setItem;
    Storage.prototype.setItem = function (key, value) {
      if (key.startsWith("clash:unreadable:"))
        throw new DOMException("Quota", "QuotaExceededError");
      set.call(this, key, value);
    };
  });
  await reloadApp(page);
  await expect(page.getByRole("alert")).toContainText("无法隔离");
  await button("关闭").click();
  await page.getByRole("button", { name: "新建对局" }).click();
  await selectTrainingCharacters(page);
  await button("开始训练").click();
  await expect(button("导出备份")).toBeVisible();
  expect(
    await page.evaluate(() => localStorage.getItem("clash:records:auto")),
  ).toBe("old");
});

test("误隔离的当前版本异步技能记录可重新校验并恢复", async ({ page }) => {
  const button = (name: string) =>
    page.getByRole("button", { name, exact: true });
  await openApp(page);
  await page.getByRole("button", { name: "新建对局" }).click();
  await selectTrainingCharacters(page);
  await button("开始训练").click();
  await button("黎明").click();
  await button("1 AP").click();
  await button("确认").click();
  await expect(button("确认分配")).toBeVisible();
  await page.evaluate(() => {
    const raw = localStorage.getItem("clash:records:auto");
    if (!raw) throw new Error("缺少自动存档");
    localStorage.setItem("clash:unreadable:auto:test", raw);
    localStorage.removeItem("clash:records:auto");
  });
  await reloadApp(page);
  await page.getByRole("button", { name: "对局记录" }).click();
  await page.getByRole("button", { name: /异常记录/ }).click();
  await button("尝试恢复").click();
  await button("读取").click();
  await expect(button("确认分配")).toBeVisible();
});

test("清空异常记录可以取消，确认后持久删除并返回全部", async ({ page }) => {
  await openApp(page);
  await page.evaluate(() => {
    localStorage.setItem("clash:unreadable:auto:a", "broken");
    localStorage.setItem("clash:unreadable:manual:b", "broken");
  });
  await reloadApp(page);
  const button = (name: string) =>
    page.getByRole("button", { name, exact: true });
  await button("对局记录").click();
  await button("异常记录 (2)").click();
  await button("清空异常记录").click();
  await button("取消").click();
  await expect(page.getByRole("article")).toHaveCount(2);
  await button("清空异常记录").click();
  await button("确认清空").click();
  await expect(button("全部")).toHaveAttribute("aria-pressed", "true");
  await reloadApp(page);
  await button("对局记录").click();
  await expect(page.getByRole("button", { name: /异常记录/ })).toHaveCount(0);
});

test.describe("移动端存档保护", () => {
  test.use({
    hasTouch: true,
    isMobile: true,
    viewport: { width: 568, height: 320 },
  });

  test("小屏覆盖自动存档前的确认在横屏和旋转后可读可点", async ({ page }) => {
    const button = (name: string) =>
      page.getByRole("button", { name, exact: true });
    await openApp(page);
    await button("新建对局").tap();
    await selectTrainingCharacters(page);
    await button("开始训练").tap();
    await button("暂停").tap();
    await button("自动存档并返回主菜单").tap();
    await button("新建对局").tap();
    const dialog = page.getByRole("dialog", { name: /覆盖自动存档/ });
    await expect(dialog).toBeVisible();
    for (const size of [
      { width: 568, height: 320 },
      { width: 320, height: 568 },
    ]) {
      await page.setViewportSize(size);
      await expect(dialog).toBeInViewport({ ratio: 0.99 });
      const message = dialog.locator("p");
      const { fontSize } = await renderedTypography(message);
      expect(fontSize, "存档保护提示字号").toBeGreaterThanOrEqual(14);
      for (const control of await dialog.getByRole("button").all()) {
        await expect(control).toBeInViewport({ ratio: 0.99 });
        await expectTouchTarget(control);
      }
    }
    await dialog.getByRole("button", { name: "取消" }).tap();
    await expect(dialog).toBeHidden();
    await button("继续对局").tap();
    await expect(page.getByRole("log")).toBeVisible();
  });
});
