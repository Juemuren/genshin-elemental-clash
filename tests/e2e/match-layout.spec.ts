import { expect, test } from "@playwright/test";
import { assignGenerals } from "./general-selection";
import { selectTrainingCharacters } from "./training-setup";

test("八人战场围绕当前座位对称布局，记录可以按座位筛选", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.goto("/");
  await page.getByRole("button", { name: "国战模式", exact: true }).click();
  await page.getByLabel("玩家人数").selectOption("8");
  await page.getByRole("button", { name: "填满人机" }).click();
  await page.getByRole("button", { name: "开始对局", exact: true }).click();
  await assignGenerals(page);
  await page.getByRole("button", { name: "确认选角" }).click();
  await expect(page.locator("[data-seat]")).toHaveCount(7);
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
  const scrollTop = await log.evaluate((element) => element.scrollTop);
  expect(scrollTop).toBeGreaterThan(0);
  await log.hover();
  await page.mouse.wheel(0, -220);
  await expect
    .poll(() => log.evaluate((element) => element.scrollTop))
    .toBeLessThan(scrollTop);
  expect(await page.evaluate(() => scrollY)).toBe(0);
  await expect(page.getByRole("button", { name: "上一页" })).toHaveCount(0);
  await page.getByRole("button", { name: "1 号位", exact: true }).click();
  await expect(log).toContainText("1 号位");
  await expect(log.getByText("8 号位", { exact: true })).toHaveCount(0);
  await page.getByRole("button", { name: "目标", exact: true }).click();
  await expect(page.getByText(/亮将确定阵营/)).toBeVisible();
  await page.getByRole("button", { name: "聊天", exact: true }).click();
  await page.getByRole("textbox", { name: "输入消息" }).fill("准备亮将");
  await page.getByRole("button", { name: "发送", exact: true }).click();
  await expect(page.getByRole("log", { name: "聊天" })).toContainText(
    "准备亮将",
  );
});

test("手牌拖动调整顺序并保留选牌状态", async ({ page }) => {
  await page.goto("/");
  await selectTrainingCharacters(page);
  await page.getByRole("button", { name: "开始训练" }).click();
  const cards = page
    .getByRole("region", { name: "卡牌区" })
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
  await expect(page.locator("[data-drag-ghost]")).toBeVisible();
  await expect(page.locator('[data-drop-slot="true"]')).toBeVisible();
  await page.mouse.up();
  await expect(page.locator("[data-drag-ghost]")).toHaveCount(0);
  await expect(page.locator('[data-drop-slot="true"]')).toHaveCount(0);
  await expect(cards.first()).toHaveText(next ?? "");
  await expect(cards.nth(1)).toHaveText(first ?? "");
  await expect(
    page
      .getByRole("region", { name: "卡牌区" })
      .locator('[aria-pressed="true"]'),
  ).toHaveCount(0);
});

test.describe("触屏", () => {
  test.use({
    viewport: { width: 390, height: 844 },
    hasTouch: true,
    isMobile: true,
  });

  test("竖屏横向显示、宽高比持久化、全局帮助与长按说明", async ({ page }) => {
    await page.goto("/");
    const stage = page.getByRole("main");
    await expect(stage).toHaveAttribute("data-rotated", "true");
    await page.getByText("设置", { exact: true }).tap();
    await page.getByLabel("宽高比").selectOption("4:3");
    await page.reload();
    await page.getByText("设置", { exact: true }).tap();
    await expect(page.getByLabel("宽高比")).toHaveValue("4:3");
    await page.getByText("设置", { exact: true }).tap();
    await selectTrainingCharacters(page);
    await page.getByRole("button", { name: "开始训练" }).tap();
    await page.getByRole("button", { name: "帮助" }).tap();
    const help = page.getByRole("dialog", { name: "帮助" });
    await expect(help.getByRole("heading", { name: "装备区" })).toBeVisible();
    const close = help.getByRole("button", { name: "关闭帮助" });
    const initial = await close.boundingBox();
    for (const name of ["卡牌区", "判定区", "角色牌", "记录", "战场", "概况"]) {
      await help.getByRole("button", { name, exact: true }).tap();
      await expect(
        help.getByRole("heading", { name, exact: true }),
      ).toBeVisible();
      await expect(help.getByRole("heading")).toHaveCount(1);
      expect(await close.boundingBox()).toEqual(initial);
      if (name === "战场") {
        const [highlight, controls] = await Promise.all([
          page.locator('[data-help-highlight="center"]').boundingBox(),
          page.locator('[data-guide="controls"]').boundingBox(),
        ]);
        if (!highlight || !controls) throw new Error("战场或操作区未显示");
        // 手机竖屏时舞台顺时针旋转，下沿对应屏幕上的左侧。
        expect(highlight.x).toBeGreaterThan(controls.x + controls.width);
      }
    }
    await close.tap();
    await expect(help).toHaveCount(0);
    const dawn = page.getByRole("button", { name: "黎明", exact: true });
    const bounds = await dawn.boundingBox();
    if (!bounds) throw new Error("技能未显示");
    const cdp = await page.context().newCDPSession(page);
    await cdp.send("Input.dispatchTouchEvent", {
      type: "touchStart",
      touchPoints: [
        { x: bounds.x + bounds.width / 2, y: bounds.y + bounds.height / 2 },
      ],
    });
    await expect(page.getByRole("tooltip")).toContainText("黎明");
    await cdp.send("Input.dispatchTouchEvent", {
      type: "touchEnd",
      touchPoints: [],
    });
    await expect(page.getByRole("heading", { name: "使用黎明" })).toHaveCount(
      0,
    );
    await dawn.tap();
    await expect(page.getByRole("tooltip")).toHaveCount(0);
    await expect(page.getByRole("heading", { name: "使用黎明" })).toBeVisible();
    expect(
      await page.evaluate(() => [
        document.documentElement.scrollWidth === innerWidth,
        document.documentElement.scrollHeight === innerHeight,
      ]),
    ).toEqual([true, true]);
  });
});

test("装备插入指定槽位并在角色技能中显示，卡牌说明贴近所在位置", async ({
  page,
}) => {
  await page.addInitScript(() => {
    const random = crypto.getRandomValues.bind(crypto);
    crypto.getRandomValues = ((array: Parameters<typeof random>[0]) => {
      if (array instanceof Uint32Array && array.length === 1) {
        array[0] = 3;
        return array;
      }
      return random(array);
    }) as typeof crypto.getRandomValues;
  });
  await page.goto("/");
  await selectTrainingCharacters(page);
  await page.getByRole("button", { name: "开始训练" }).click();
  await page.getByRole("button", { name: "跳过摸牌", exact: true }).click();

  const equipment = page.getByRole("region", { name: "装备区" });
  await expect(equipment.locator('[aria-label$="槽空置"]')).toHaveCount(5);
  const weapon = page
    .getByRole("region", { name: "卡牌区" })
    .getByRole("button", { name: /狼的末路/ });
  await weapon.hover();
  const tip = page.getByRole("tooltip");
  await expect(tip).toContainText("如狼");
  const tipBounds = await tip.boundingBox();
  const cardBounds = await weapon.boundingBox();
  if (!tipBounds || !cardBounds) throw new Error("牌面说明未显示");
  expect(tipBounds.y + tipBounds.height).toBeLessThan(cardBounds.y);
  expect(tipBounds.x + tipBounds.width / 2).toBeCloseTo(
    cardBounds.x + cardBounds.width / 2,
    0,
  );

  await weapon.click();
  await page
    .getByRole("button", { name: "选择迪卢克为目标", exact: true })
    .click();
  await page.getByRole("button", { name: "使用", exact: true }).click();

  const slot = equipment.getByRole("button", {
    name: /武器.*狼的末路.*[♠♥♣♦][A-Z\d]+/,
  });
  await expect(slot).toBeVisible();
  await expect(equipment.locator('[aria-label$="槽空置"]')).toHaveCount(4);
  const skill = page.getByRole("button", { name: "如狼", exact: true });
  await expect(skill).toBeVisible();
  await skill.hover();
  await expect(tip).toContainText("如狼");
  const slotBounds = await slot.boundingBox();
  if (!slotBounds) throw new Error("装备槽未显示");
  await page.mouse.click(
    slotBounds.x + slotBounds.width / 2,
    slotBounds.y + slotBounds.height / 2,
  );
  await page.mouse.move(2, 2);
  await expect(tip).toHaveCount(0);
});
