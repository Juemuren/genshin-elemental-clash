import { expect, test } from "@playwright/test";

test("八人战场围绕当前座位对称布局，记录可以按座位筛选", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.goto("/");
  await page.getByRole("button", { name: "国战模式", exact: true }).click();
  await page.getByLabel("玩家人数").selectOption("8");
  await page.getByRole("button", { name: "开始对局", exact: true }).click();
  const seats = await page.locator("[data-seat]").evaluateAll((items) =>
    items.map((item) => ({
      x: (item as HTMLElement).style.left,
      y: (item as HTMLElement).style.top,
    })),
  );
  expect(seats.filter(({ y }) => y === "9px")).toHaveLength(3);
  expect(
    seats
      .filter(({ x }) => x === "11%")
      .map(({ y }) => y)
      .sort(),
  ).toEqual(
    seats
      .filter(({ x }) => x === "89%")
      .map(({ y }) => y)
      .sort(),
  );
  const log = page.getByRole("log");
  await expect(log).toContainText("8 号位");
  await page.getByRole("button", { name: "1 号位", exact: true }).click();
  await expect(log).toContainText("1 号位");
  await expect(log.getByText("8 号位", { exact: true })).toHaveCount(0);
  await page.getByRole("button", { name: "目标", exact: true }).click();
  await expect(page.getByText(/亮将确定阵营/)).toBeVisible();
});

test("手牌拖动调整顺序并保留选牌状态", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "开始训练" }).click();
  const cards = page
    .getByRole("region", { name: "我的手牌" })
    .getByRole("button");
  const first = await cards.first().textContent();
  const next = await cards.nth(1).textContent();
  const from = await cards.first().boundingBox();
  const to = await cards.nth(1).boundingBox();
  if (!from || !to) throw new Error("手牌未显示");
  await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2);
  await page.mouse.down();
  await page.mouse.move(to.x + to.width / 2, to.y + to.height / 2, {
    steps: 10,
  });
  await page.mouse.up();
  await expect(cards.first()).toHaveText(next ?? "");
  await expect(cards.nth(1)).toHaveText(first ?? "");
  await expect(
    page
      .getByRole("region", { name: "我的手牌" })
      .locator('[aria-pressed="true"]'),
  ).toHaveCount(0);
});

test.describe("触屏", () => {
  test.use({
    viewport: { width: 390, height: 844 },
    hasTouch: true,
    isMobile: true,
  });

  test("竖屏横向显示、宽高比持久化、点按查看技能说明", async ({ page }) => {
    await page.goto("/");
    const stage = page.getByRole("main");
    await expect(stage).toHaveAttribute("data-rotated", "true");
    await page.getByText("设置", { exact: true }).tap();
    await page.getByLabel("宽高比").selectOption("4:3");
    await page.reload();
    await page.getByText("设置", { exact: true }).tap();
    await expect(page.getByLabel("宽高比")).toHaveValue("4:3");
    await page.getByText("设置", { exact: true }).tap();
    await page.getByRole("button", { name: "开始训练" }).tap();
    await page.getByRole("button", { name: "查看说明" }).tap();
    await page.getByRole("button", { name: "黎明", exact: true }).tap();
    await expect(page.getByRole("button", { name: "关闭说明" })).toBeVisible();
    await expect(page.getByRole("heading", { name: "使用黎明" })).toHaveCount(
      0,
    );
    expect(
      await page.evaluate(() => [
        document.documentElement.scrollWidth === innerWidth,
        document.documentElement.scrollHeight === innerHeight,
      ]),
    ).toEqual([true, true]);
  });
});
