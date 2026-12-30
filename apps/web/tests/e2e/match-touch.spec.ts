import { expect, test } from "@playwright/test";
import { openApp, reloadApp } from "./app";
import { startEightPlayerMatch } from "./eight-player-setup";
import {
  expectWithin,
  screenBox,
  screenPoint,
  screenSize,
  tolerance,
} from "./geometry";
import {
  expectInVisibleArea,
  expectTouchTarget,
  fullscreenViewports,
  renderedTypography,
} from "./panel-layout";
import { selectTrainingCharacters } from "./training-setup";

test("拖动手牌调整顺序", async ({ page }) => {
  await openApp(page);
  await page.getByRole("button", { name: "新建对局" }).click();
  await selectTrainingCharacters(page);
  await page.getByRole("button", { name: "开始训练" }).click();
  const cards = page
    .getByRole("region", { name: "卡牌区" })
    .getByRole("button");
  const first = await cards.first().textContent();
  const next = await cards.nth(1).textContent();
  const from = screenPoint(await screenBox(cards.first(), "手牌未显示"));
  const to = screenPoint(await screenBox(cards.nth(1), "手牌未显示"));
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  await page.mouse.move(to.x, to.y, {
    steps: 10,
  });
  await page.mouse.up();
  await expect(cards.first()).toHaveText(next ?? "");
  await expect(cards.nth(1)).toHaveText(first ?? "");
});

test.describe("触屏", () => {
  test.use({
    viewport: { width: 390, height: 844 },
    hasTouch: true,
    isMobile: true,
  });

  test("全屏八人局保留七名对手和可读手牌", async ({ page }) => {
    await startEightPlayerMatch(page);
    const fighters = page.locator("[data-seat] [data-fighter]");
    await expect(fighters).toHaveCount(7);
    const hand = page.locator("[data-zone=hand] strong").first();
    for (const size of fullscreenViewports) {
      await page.setViewportSize(size);
      await expect(page.locator("main")).toHaveAttribute(
        "data-rotated",
        String(size.width < size.height),
      );
      await expect
        .poll(async () => (await renderedTypography(hand)).fontSize)
        .toBeGreaterThanOrEqual(11.9);
      for (const fighter of await fighters.all())
        await expectInVisibleArea(fighter, "对手可见");
      await expectTouchTarget(
        page.getByRole("button", { name: "暂停", exact: true }),
        30,
      );
    }
  });
  test("竖屏旋转后沿对局记录滑动可查看较早消息", async ({ page }) => {
    await startEightPlayerMatch(page);
    await page.setViewportSize({ width: 390, height: 844 });
    const log = page.getByRole("log");
    await expect(log).toContainText("八号位");
    await expect(page.locator('[data-rotated="true"]')).toBeVisible();
    const seats = page.locator("[data-seat] [data-fighter]");
    await expect(seats).toHaveCount(7);
    for (const seat of await seats.all())
      await expect(seat).toBeInViewport({ ratio: 0.99 });
    await page.getByRole("button", { name: "暂停", exact: true }).tap();
    const resume = page.getByRole("button", { name: "继续对局" });
    const bounds = screenSize(await screenBox(resume));
    expect(bounds.height).toBeGreaterThan(bounds.width);
    await resume.tap();
    const top = await log.evaluate((node) => {
      node.parentElement?.style.setProperty("max-height", "300px");
      node.scrollTop = node.scrollHeight;
      return node.scrollTop;
    });
    const logBox = await screenBox(log);
    const x = logBox.right - 12;
    const y = (logBox.top + logBox.bottom) / 2;
    expect(top).toBeGreaterThan(0);
    const client = await page.context().newCDPSession(page);
    for (let i = 0; i <= 6; i++) {
      await client.send("Input.dispatchTouchEvent", {
        type: i ? "touchMove" : "touchStart",
        touchPoints: [{ x: x - i * 10, y }],
      });
    }
    await client.send("Input.dispatchTouchEvent", {
      type: "touchEnd",
      touchPoints: [],
    });
    await expect
      .poll(() => log.evaluate((node) => node.scrollTop))
      .toBeLessThan(top);
  });

  test("自适应宽高比铺满非预设比例屏幕，并可切换到新增预设", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 700, height: 400 });
    await openApp(page);
    const stage = page.locator("main");
    const auto = screenSize(await screenBox(stage));
    expectWithin(auto.width, 700, tolerance.contract);
    expectWithin(auto.height, 400, tolerance.contract);
    await page.getByRole("button", { name: "设置", exact: true }).tap();
    const choice = page.getByRole("combobox", { name: "宽高比" });
    await expect(choice).toHaveText("自适应");
    await expect(choice.locator("svg")).toHaveCount(1);
    await expect(choice).toHaveCSS("background-image", "none");
    await choice.tap();
    await page.getByRole("option", { name: "20:9", exact: true }).tap();
    await page
      .getByRole("dialog", { name: "设置" })
      .getByRole("button", { name: "关闭" })
      .tap();
    const preset = screenSize(await screenBox(stage));
    expectWithin(preset.width, 700, tolerance.contract);
    expect(preset.height).toBeLessThan(400);
  });

  test("触屏宽高比设置可保存，长按技能可查看说明", async ({ page }) => {
    await openApp(page);
    await page.getByRole("button", { name: "设置", exact: true }).tap();
    await page.getByRole("combobox", { name: "宽高比" }).tap();
    const option = page.getByRole("option", { name: "4:3", exact: true });
    const optionBox = screenSize(await screenBox(option));
    expect(optionBox.height).toBeGreaterThan(optionBox.width);
    await option.tap();
    await reloadApp(page);
    await page.getByRole("button", { name: "设置", exact: true }).tap();
    await expect(page.getByRole("combobox", { name: "宽高比" })).toHaveText(
      "4:3",
    );
    await page
      .getByRole("dialog", { name: "设置" })
      .getByRole("button", { name: "关闭" })
      .tap();
    await page.getByRole("button", { name: "新建对局" }).tap();
    await selectTrainingCharacters(page);
    await page.getByRole("button", { name: "开始训练" }).tap();
    const dawn = page.getByRole("button", { name: "黎明", exact: true });
    const point = screenPoint(await screenBox(dawn, "技能未显示"));
    const cdp = await page.context().newCDPSession(page);
    await cdp.send("Input.dispatchTouchEvent", {
      type: "touchStart",
      touchPoints: [{ x: point.x, y: point.y }],
    });
    await expect(page.getByRole("tooltip")).toContainText("黎明");
    await cdp.send("Input.dispatchTouchEvent", {
      type: "touchEnd",
      touchPoints: [],
    });
    await expect(page.getByRole("heading", { name: "发动黎明" })).toHaveCount(
      0,
    );
    await dawn.tap();
    await expect(page.getByRole("tooltip")).toHaveCount(0);
    await expect(page.getByRole("heading", { name: "发动黎明" })).toBeVisible();
    expect(
      await page.evaluate(() => [
        document.documentElement.scrollWidth === innerWidth,
        document.documentElement.scrollHeight === innerHeight,
      ]),
    ).toEqual([true, true]);
  });
});
