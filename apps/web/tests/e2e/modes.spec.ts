import { expect, type Page, test } from "@playwright/test";
import { choiceButtonContract } from "../../src/shared/styles/contracts";
import { openApp } from "./app";
import { assignGenerals } from "./general-selection";
import {
  expectButtonBoundary,
  expectSameLogicalAxis,
  expectWithin,
  logicalLength,
  renderedTextBox,
  screenBox,
  screenMaxSide,
  screenPoint,
  tolerance,
} from "./geometry";

async function waitForAction(page: Page, name: string) {
  const action = page.getByRole("button", { name, exact: true });
  const skip = page.getByRole("button", { name: "跳过", exact: true });
  for (let i = 0; i < 12; i++) {
    // 国战中可能先经过三个非本地座位的亮将、摸牌、出牌和弃牌，每人最多等待 5.5 秒。
    await expect(action.or(skip).first()).toBeVisible({ timeout: 22000 });
    if (await action.isVisible()) return action;
    await skip.click();
  }
  throw new Error(`连续跳过技能后仍未出现「${name}」`);
}

test("切换模式后可打开和关闭对应规则", async ({ page }) => {
  await openApp(page);
  await page.getByRole("button", { name: "新建对局" }).click();
  const rules = page.getByRole("button", { name: "模式规则" });
  for (const mode of ["训练模式", "国战模式"]) {
    await page.getByRole("button", { name: mode, exact: true }).click();
    await rules.click();
    const dialog = page.getByRole("dialog", { name: mode });
    await expect(dialog.getByRole("heading").first()).toBeVisible();
    if (mode === "国战模式") {
      await expect(dialog.locator("aside strong")).toHaveText([
        "【生命积分】",
        "【行动积分】",
      ]);
      await dialog.getByRole("button", { name: "关闭规则" }).click();
    } else {
      await page.keyboard.press("Escape");
    }
    await expect(dialog).toBeHidden();
  }
});

test.describe("移动端横屏大厅", () => {
  test.use({ hasTouch: true, viewport: { width: 390, height: 844 } });

  test("切换人机面板随游戏旋转并可点选", async ({ page }) => {
    await openApp(page);
    await page.getByRole("button", { name: "新建对局" }).tap();
    const trigger = page.getByRole("button", { name: "切换人机" });
    await trigger.tap();
    const panel = page.getByRole("group", { name: "切换人机" });
    await expect(panel).toBeInViewport({ ratio: 0.99 });
    const choice = panel.getByRole("button", { name: "基础人机" });
    const choiceBox = await screenBox(choice);
    expect(choiceBox.bottom - choiceBox.top).toBeGreaterThan(
      choiceBox.right - choiceBox.left,
    );
    // 两个标签均为四个汉字，比较旋转和缩放后的实际字宽。
    for (const size of [
      { width: 390, height: 844 },
      { width: 844, height: 390 },
    ]) {
      await page.setViewportSize(size);
      const rotated = size.width < size.height;
      await expect(page.locator("main")).toHaveAttribute(
        "data-rotated",
        String(rotated),
      );
      await expect
        .poll(async () =>
          Math.abs(
            screenMaxSide(await renderedTextBox(trigger)) -
              screenMaxSide(await renderedTextBox(choice)),
          ),
        )
        .toBeLessThan(tolerance.font);
      const reference = await screenBox(trigger, "切换人机按钮不可见");
      const em = screenMaxSide(await renderedTextBox(trigger)) / 4;
      expectWithin(
        logicalLength(reference, rotated, "height"),
        em * Number.parseFloat(choiceButtonContract.height),
        tolerance.contract,
      );
      const options = panel.getByRole("button");
      const start = rotated ? "top" : "left";
      const selected = await renderedTextBox(options.first());
      const other = await renderedTextBox(choice);
      expectWithin(
        selected[start],
        other[start],
        tolerance.contract,
        "勾选标记不改变文字起点",
      );
      const first = await screenBox(options.first(), "人机选项不可见");
      const last = await screenBox(options.last(), "人机选项不可见");
      // 舞台顺时针旋转后，纵向列表从右向左排列。
      const gap = rotated ? first.left - last.right : last.top - first.bottom;
      expectWithin(
        gap,
        em * Number.parseFloat(choiceButtonContract.gap),
        tolerance.contract,
      );
      for (const option of await options.all()) {
        const visible = await screenBox(option, "人机选项不可见");
        expectSameLogicalAxis(
          visible,
          reference,
          rotated,
          "height",
          tolerance.contract,
        );
        // 舞台内按逻辑字号排版后缩放，顶层弹出层按实际字号排版，
        // 字形宽度在不同平台上有舍入误差，与文字长度断言保持同样容差。
        expectSameLogicalAxis(
          visible,
          reference,
          rotated,
          "width",
          tolerance.font,
        );
        await expectButtonBoundary(option);
      }
      await expectButtonBoundary(trigger);
    }
    const target = await screenBox(choice, "人机选项不可见");
    await page.touchscreen.tap(screenPoint(target).x, target.top + 2);
    await expect(panel).toBeHidden();
    await expect(page.getByRole("article", { name: "2 号位" })).toContainText(
      "基础人机",
    );
    await trigger.tap();
    await expect(choice).toHaveAttribute("aria-current", "true");
    const idle = panel.getByRole("button", { name: "无为人机" });
    expectWithin(
      (await renderedTextBox(idle)).left,
      (await renderedTextBox(choice)).left,
      tolerance.contract,
    );
  });
});

for (const viewport of [
  { width: 1280, height: 720 },
  { width: 568, height: 320 },
  { width: 798, height: 384 },
  { width: 320, height: 568 },
]) {
  test.describe(`训练座位 ${viewport.width} × ${viewport.height}`, () => {
    test.use({ viewport, hasTouch: true });
    test("训练座位的切换人机与双方选择角色按钮同宽同高", async ({ page }) => {
      await openApp(page);
      await page.getByRole("button", { name: "新建对局" }).click();
      const choose = page.getByRole("button", {
        name: "选择角色",
        exact: true,
      });
      const change = page.getByRole("button", {
        name: "切换人机",
        exact: true,
      });
      await expect(choose).toHaveCount(2);

      const seats = page.getByRole("region", { name: "房间座位" });
      const player = seats.getByRole("article", { name: "1 号位" });
      const controller = player.getByRole("button", { name: "切换控制者" });
      await player.getByRole("spinbutton").fill("3");
      await seats
        .getByRole("article", { name: "2 号位" })
        .getByRole("spinbutton")
        .fill("6");
      await player.getByRole("button", { name: "增加初始手牌" }).click();
      await expect(player.getByRole("spinbutton")).toHaveValue("4");
      await player.getByRole("button", { name: "减少初始手牌" }).click();
      await controller.click();
      await player.getByRole("button", { name: "基础人机" }).click();
      await expect(player.getByRole("strong")).toHaveText("基础人机");
      await controller.click();
      await player.getByRole("button", { name: "玩家", exact: true }).click();
      await expect(player.getByRole("strong")).toHaveText("玩家");
      await expect(player.getByRole("spinbutton")).toHaveValue("3");
      const reference = await screenBox(change);
      for (const button of await choose.all()) {
        const box = await screenBox(button);
        for (const axis of ["width", "height"] as const)
          expectSameLogicalAxis(
            box,
            reference,
            viewport.width < viewport.height,
            axis,
            tolerance.contract,
          );
      }
    });
  });
}

test("训练可切换人机类型并为双方选择相同角色", async ({ page }) => {
  await openApp(page);
  await page.getByRole("button", { name: "新建对局" }).click();
  const seats = page.getByRole("region", { name: "房间座位" });
  await expect(seats.getByRole("article")).toHaveCount(2);
  await expect(
    seats.getByRole("article", { name: "2 号位" }).getByRole("strong"),
  ).toHaveText("无为人机 · 木桩");
  await expect(page.getByRole("dialog")).toHaveCount(0);
  const start = page.getByRole("button", { name: "开始训练" });
  await expect(start).toBeDisabled();
  await seats
    .getByRole("article", { name: "2 号位" })
    .getByRole("button", { name: "选择角色" })
    .click();
  const bot = page.getByRole("dialog", { name: "选择人机角色" });
  const candidates = bot
    .getByRole("region", { name: "选择角色" })
    .getByRole("button");
  await expect(candidates.filter({ hasText: "迪卢克" })).toBeVisible();
  await bot.getByRole("combobox", { name: "势力" }).click();
  const gods = bot.getByRole("treeitem", { name: "魔神" });
  await gods.press("ArrowRight");
  await bot.getByRole("treeitem", { name: "愚人", exact: true }).click();
  await bot.getByRole("combobox", { name: "神之眼属性" }).click();
  await bot.getByRole("option", { name: "火", exact: true }).click();
  await expect(candidates).toHaveCount(1);
  await expect(candidates).toContainText("女士");
  await bot.getByRole("searchbox").fill("木");
  await expect(bot.getByRole("status")).toBeVisible();
  await bot.getByRole("combobox", { name: "势力" }).click();
  await gods.press("ArrowLeft");
  await expect(bot.getByRole("treeitem", { name: "愚人" })).toBeHidden();
  await gods.click();
  await bot.getByRole("combobox", { name: "神之眼属性" }).click();
  await bot
    .getByRole("option", { name: "全部神之眼属性", exact: true })
    .click();
  await expect(candidates).toHaveCount(1);
  await candidates.filter({ hasText: "木桩" }).click();

  await bot.getByRole("button", { name: "确认选角" }).click();
  await expect(start).toBeDisabled();
  await seats.getByRole("button", { name: "切换人机" }).click();
  await page.getByRole("button", { name: "基础人机" }).click();
  await expect(
    seats.getByRole("article", { name: "2 号位" }).getByRole("strong"),
  ).toHaveText("基础人机 · 木桩");
  await seats.getByRole("button", { name: "选择角色" }).first().click();
  const player = page.getByRole("dialog", { name: "选择玩家角色" });
  await player.getByRole("button").filter({ hasText: "木桩" }).click();
  await player.getByRole("button", { name: "确认选角" }).click();
  await start.click();
  await expect(
    page.locator("[data-fighter]").filter({ hasText: "木桩" }),
  ).toHaveCount(2);
});

test("普通房间可添加、移除和切换人机策略", async ({ page }) => {
  await openApp(page);
  await page.getByRole("button", { name: "新建对局" }).click();
  await page.getByRole("button", { name: "单挑模式", exact: true }).click();
  const seats = page.getByRole("region", { name: "房间座位" });
  await expect(seats.getByRole("article")).toHaveCount(2);
  const start = page.getByRole("button", { name: "开始对局" });
  await expect(start).toBeDisabled();
  await seats.getByRole("button", { name: "添加人机" }).click();
  await page.keyboard.press("Escape");
  await expect(start).toBeDisabled();
  await seats.getByRole("button", { name: "添加人机" }).click();
  await page.getByRole("button", { name: "无为人机" }).click();
  await expect(
    seats.getByRole("strong").filter({ hasText: "无为人机" }),
  ).toBeVisible();
  await expect(start).toBeEnabled();
  await seats.getByRole("button", { name: "移除人机" }).click();
  await expect(start).toBeDisabled();
  await page.getByRole("button", { name: "身份模式", exact: true }).click();
  await expect(seats.getByRole("article")).toHaveCount(3);
  await page.getByRole("combobox", { name: "玩家人数" }).click();
  await page.getByRole("option", { name: "8", exact: true }).click();
  await expect(seats.getByRole("article")).toHaveCount(8);
  const third = seats.getByRole("article", { name: "3 号位" });
  await third.getByRole("button", { name: "添加人机" }).click();
  await page.getByRole("button", { name: "基础人机" }).click();
  const fill = page.getByRole("button", { name: "填满人机" });
  await fill.click();
  await page.getByRole("button", { name: "无为人机" }).click();
  await expect(third).toContainText("基础人机");
  await expect(
    seats.getByRole("strong").filter({ hasText: "无为人机" }),
  ).toHaveCount(6);
  await expect(fill).toBeDisabled();
  const first = seats.getByRole("article", { name: "1 号位" });
  await third.getByRole("button", { name: "交换座位" }).click();
  await expect(first).toContainText("基础人机");
  await expect(third.getByRole("button", { name: "切换控制者" })).toBeVisible();
  await first.getByRole("button", { name: "交换座位" }).click();
  await expect(third).toContainText("基础人机");
  await third.getByRole("button", { name: "移除人机" }).click();
  await fill.click();
  await page.getByRole("button", { name: "基础人机" }).click();
  await expect(third).toContainText("基础人机");
  await expect(start).toBeEnabled();
});

test("单挑在进入对局后选角并可以出牌", async ({ page }) => {
  await openApp(page);
  await page.getByRole("button", { name: "新建对局" }).click();
  await page.getByRole("button", { name: "单挑模式", exact: true }).click();
  const picker = page.getByRole("region", { name: "选择角色" });
  await expect(picker).toHaveCount(0);
  await page.getByRole("button", { name: "填满人机" }).click();
  await page.getByRole("button", { name: "无为人机" }).click();
  await page.getByRole("button", { name: "开始对局", exact: true }).click();
  const back = page.getByRole("button", { name: "返回", exact: true });
  const pause = page.getByRole("button", { name: "暂停", exact: true });
  await expect(back).toBeVisible();
  await expect(pause).toHaveCount(0);
  await back.click();
  await page.getByRole("button", { name: "开始对局", exact: true }).click();
  await picker.getByRole("button").first().click();
  await page.getByRole("button", { name: "确认选角" }).click();
  const draw = await waitForAction(page, "摸 0 张");
  await expect(pause).toBeVisible();
  await expect(back).toHaveCount(0);
  await draw.click();
  await waitForAction(page, "结束出牌");
});

test("国战拖入主副将后可以开局亮将", async ({ page }) => {
  await openApp(page);
  await page.getByRole("button", { name: "新建对局" }).click();
  await page.getByRole("button", { name: "国战模式", exact: true }).click();
  await page.getByRole("button", { name: "填满人机" }).click();
  await page.getByRole("button", { name: "无为人机" }).click();
  await page.getByRole("button", { name: "开始对局", exact: true }).click();
  const first = page
    .getByRole("region", { name: "选择角色" })
    .getByRole("button")
    .first();
  await expect(first).toHaveAttribute("aria-pressed", "false");
  const detailName = page.getByRole("complementary").locator("strong").first();
  await expect(detailName).toHaveText(
    await first.locator("strong").allTextContents(),
  );
  await assignGenerals(page);
  const mainSlot = page.getByRole("button", { name: "主将", exact: true });
  const deputySlot = page.getByRole("button", { name: "副将", exact: true });
  const [name] = await mainSlot.locator("span").allTextContents();
  if (!name) throw new Error("缺少主将名称");
  await mainSlot.click();
  await expect(detailName).toHaveText(name);
  await expect(mainSlot).toContainText(name);
  await mainSlot.dragTo(deputySlot);
  await expect(deputySlot).toContainText(name);
  await page.getByRole("button", { name: "确认选角" }).click();
  await expect(
    page.getByRole("heading", { name: "暗将", exact: true }),
  ).toHaveCount(8);
  const reveal = await waitForAction(page, "亮出双将");
  const halves = page.locator("footer [data-general]");
  const tip = page.getByRole("tooltip");
  await page.mouse.move(0, 0);
  await halves.first().hover();
  await expect(tip).toContainText("HP");
  const main = (await tip.locator("strong").first().textContent()) ?? "";
  await halves.last().hover();
  await expect(tip.locator("strong").first()).not.toHaveText(main);
  const deputy = (await tip.locator("strong").first().textContent()) ?? "";
  await page.locator("[data-seat] [data-general]").first().hover();
  await expect(tip).toHaveText("暗将");
  await reveal.click();
  await expect(page.locator("footer [data-fighter] h2")).toHaveText([
    main,
    deputy,
  ]);
  await expect(page.getByRole("button", { name: /^手牌 7/ })).toBeVisible();
});

test("单机四模式可切换座位分配，固定单挑可以选后手", async ({ page }) => {
  await openApp(page);
  await page.getByRole("button", { name: "新建对局" }).click();
  for (const mode of ["弑神模式", "身份模式", "国战模式", "单挑模式"]) {
    await page.getByRole("button", { name: mode, exact: true }).click();
    const fixed = page.getByRole("radio", { name: "固定座位" });
    const control = page.getByRole("button", { name: "移到此座" });
    await expect(fixed).toBeChecked();
    await page.getByRole("radio", { name: "随机座位" }).check();
    await expect(control).toHaveCount(0);
    const seats = page.getByRole("region", { name: "房间座位" });
    await expect(seats).not.toContainText(/\d+ 号位/);
    await fixed.check();
    await expect(seats).toContainText("1 号位");
    await expect(control.first()).toBeVisible();
  }
  await page.getByRole("button", { name: "移到此座" }).click();
  await page.getByRole("button", { name: "填满人机" }).click();
  await page.getByRole("button", { name: "无为人机" }).click();
  await page.getByRole("button", { name: "开始对局", exact: true }).click();
  await expect(page.getByText(/单挑模式 · 2 号位 · 后/)).toBeVisible();
});

test("全人机观战可暂停、切换视角、调速和接管", async ({ page }) => {
  await openApp(page);
  await page.getByRole("button", { name: "新建对局" }).click();
  await page.getByRole("button", { name: "单挑模式", exact: true }).click();
  await page.getByRole("button", { name: "切换控制者" }).click();
  await page.getByRole("button", { name: "基础人机" }).click();
  await page.getByRole("button", { name: "填满人机" }).click();
  await page.getByRole("button", { name: "基础人机" }).click();
  await page.getByRole("button", { name: "开始对局" }).click();
  const controls = page.locator('[data-guide="controls"]');
  await controls
    .getByRole("button", { name: "暂停", exact: true })
    .click({ timeout: 5000 });
  await page.setViewportSize({ width: 568, height: 320 });
  const perspective = controls.getByRole("combobox", { name: "观战视角" });
  await perspective.click();
  await page.getByRole("option", { name: /1 号位/ }).click();
  await expect(
    controls.getByRole("button", { name: "接管 1 号位" }),
  ).toBeVisible();
  const info = page.locator('[data-guide="log"]');
  const filter = info.getByRole("button", { name: "1 号位", exact: true });
  await filter.click();
  const objective = info.getByRole("button", { name: "目标", exact: true });
  await objective.click();
  await perspective.click();
  await page.getByRole("option", { name: /2 号位/ }).click();
  await expect(objective).toHaveAttribute("aria-pressed", "true");
  await info.getByRole("button", { name: "对局", exact: true }).click();
  await expect(filter).toHaveAttribute("aria-pressed", "true");
  await controls.getByRole("combobox", { name: "播放速度" }).click();
  await page.getByRole("option", { name: "4×", exact: true }).click();
  await controls.getByRole("button", { name: "接管 2 号位" }).click();
  await expect(perspective).toHaveCount(0);
});

test("自动跟随换座时帮助保留选中的区域", async ({ page }) => {
  await openApp(page);
  await page.getByRole("button", { name: "新建对局" }).click();
  await page.getByRole("button", { name: "单挑模式", exact: true }).click();
  await page.getByRole("button", { name: "切换控制者" }).click();
  await page.getByRole("button", { name: "无为人机" }).click();
  await page.getByRole("button", { name: "填满人机" }).click();
  await page.getByRole("button", { name: "无为人机" }).click();
  await page.getByRole("button", { name: "开始对局" }).click();
  const controls = page.locator('[data-guide="controls"]');
  await controls.getByRole("combobox", { name: "播放速度" }).click();
  await page.getByRole("option", { name: "4×", exact: true }).click();
  await page.getByRole("button", { name: "帮助", exact: true }).click();
  const help = page.getByRole("dialog", { name: "帮助" });
  const hand = help.getByRole("button", { name: "手牌区" });
  await hand.click();
  const view = page.locator("[data-view-seat]");
  const initial = await view.getAttribute("data-view-seat");
  await expect(view).not.toHaveAttribute("data-view-seat", String(initial), {
    timeout: 10000,
  });
  await expect(hand).toHaveAttribute("aria-pressed", "true");
  await expect(help.locator('[data-help-highlight="hand"]')).toBeVisible();
});
