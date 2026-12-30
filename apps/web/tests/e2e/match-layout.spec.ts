import { expect, type Page, test } from "@playwright/test";
import { openApp, reloadApp } from "./app";
import { controller } from "./controls";
import { assignGenerals } from "./general-selection";
import {
  expectWithin,
  screenBox,
  screenBoxes,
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

async function startEightPlayerMatch(page: Page) {
  await page.setViewportSize({ width: 1280, height: 720 });
  await openApp(page);
  await page.getByRole("button", { name: "新建对局" }).click();
  await page.getByRole("button", { name: "国战模式", exact: true }).click();
  await page.getByRole("combobox", { name: "玩家人数" }).click();
  await page.getByRole("option", { name: "8", exact: true }).click();
  await page.getByRole("button", { name: "填满人机" }).click();
  await page.getByRole("button", { name: "无为人机" }).click();
  await page.getByRole("button", { name: "开始对局", exact: true }).click();
  await assignGenerals(page);
  await page.getByRole("button", { name: "确认选角" }).click();
}

test("八人局逆时针排座，装备和状态无需滚动且不遮挡下一排", async ({ page }) => {
  await startEightPlayerMatch(page);
  await page.locator("footer [data-fighter]").waitFor();
  await page.evaluate(async () => {
    const path =
      performance
        .getEntriesByType("resource")
        .find(
          (e) =>
            new URL(e.name).pathname ===
            "/apps/web/src/application/match/store.ts",
        )?.name ?? "/apps/web/src/application/match/store.ts";
    const { matchStore }: typeof import("../../src/application/match/store") =
      await import(path);
    const { game, leave } = matchStore.getState();
    if (!game) throw new Error("对局未开始");
    // 布局样本只取开局视图。取消人机任务，避免它覆盖下面注入的静态局面。
    leave();
    const sample = game.player.hand[0];
    if (!sample) throw new Error("布局样本需要手牌");
    const cards = Array.from({ length: 8 }, (_, id) => ({
      ...sample,
      id: id + 1000,
      kind:
        ["狼的末路", "玉璋护盾", "降临之翼", "守候之翼", "命运圣书"][id] ??
        "普通攻击",
    }));
    matchStore.setState({
      game: {
        ...game,
        turn: (game.seat + 2) % 8,
        fighters: game.fighters.map((entry, index) =>
          index === game.seat
            ? entry
            : {
                ...entry,
                team: "蒙德",
                fighter: {
                  ...entry.fighter,
                  points: { ...entry.fighter.points, 限定积分: 2, 磨损积分: 1 },
                  piles: {
                    装备区: cards.slice(0, 5),
                    判定区: cards.slice(5, 7),
                    蓄力: cards.slice(7),
                  },
                },
              },
        ),
      },
    });
  });
  const status = page.locator("[data-seat] [data-fighter] + div");
  await expect(status.first().getByRole("button")).toHaveCount(4);
  await expect(
    page.locator('[data-seat] [data-zone="equipment"]').first(),
  ).toContainText("狼的末路");
  expect(
    await status.evaluateAll((nodes) =>
      nodes.every(
        (node) =>
          node.scrollHeight <= node.clientHeight &&
          node.scrollWidth <= node.clientWidth,
      ),
    ),
  ).toBe(true);
  const seats = page.locator("[data-seat]");
  await expect(seats).toHaveCount(7);
  const seatBoxes = await screenBoxes(seats);
  const seatIds = await seats.evaluateAll((nodes) =>
    nodes.map((node) => Number(node.getAttribute("data-seat"))),
  );
  const boxes = seatBoxes.map((box, index) => {
    const seat = seatIds[index];
    if (seat === undefined) throw new Error("缺少座位编号");
    return { left: box.left, top: box.top, bottom: box.bottom, seat };
  });
  const counters = await screenBox(page.locator('[data-guide="counters"]'));
  for (const seat of await seats.all()) {
    const box = await screenBox(seat);
    expect(box.right).toBeLessThanOrEqual(counters.left);
    await expect(seat.locator('[data-zone="equipment"]')).toHaveCount(5);
  }
  const local = Number(
    await page.locator("footer [data-fighter]").getAttribute("data-fighter"),
  );
  const distance = (seat: number) => (seat - 1 - local + 8) % 8;
  const order = boxes.sort((a, b) => distance(a.seat) - distance(b.seat));
  function opponent(index: number) {
    const box = order[index];
    if (!box) throw new Error(`缺少对手布局：${index}`);
    return box;
  }
  expect(opponent(0).left).toBeGreaterThan(opponent(6).left);
  expect(opponent(1).bottom).toBeLessThan(opponent(0).top);
  expect(opponent(5).bottom).toBeLessThan(opponent(6).top);
  expect(opponent(2).left).toBeGreaterThan(opponent(3).left);
  expect(opponent(3).left).toBeGreaterThan(opponent(4).left);
  for (const size of [
    { width: 568, height: 320 },
    { width: 667, height: 375 },
    { width: 844, height: 390 },
  ]) {
    await page.setViewportSize(size);
    await expect(page.locator("main")).toBeInViewport({ ratio: 0.99 });
    const layout = await screenBoxes(seats);
    for (const seat of await seats.all())
      await expect(seat).toBeInViewport({ ratio: 0.99 });
    for (const [i, a] of layout.entries())
      for (const b of layout.slice(i + 1))
        expect(
          a.right <= b.left ||
            a.left >= b.right ||
            a.bottom <= b.top ||
            a.top >= b.bottom,
          "满装备的相邻座位不能重叠",
        ).toBe(true);
  }
});

test("八人对局的记录可滚动、按座位筛选并发送聊天消息", async ({ page }) => {
  await startEightPlayerMatch(page);
  const log = page.getByRole("log");
  await expect(log).toContainText("八号位");
  const tabs = page.getByRole("button", { name: /^(目标|对局|聊天)$/ });
  await expect(tabs).toHaveCount(3);
  const row = screenSize(await screenBox(tabs.first().locator("..")));
  for (const tab of await screenBoxes(tabs))
    expectWithin(screenSize(tab).width, row.width / 3, tolerance.contract);
  await log.evaluate((node) => {
    node.parentElement?.style.setProperty("max-height", "210px");
    node.scrollTop = node.scrollHeight;
  });
  const scrollTop = await log.evaluate((element) => element.scrollTop);
  expect(scrollTop).toBeGreaterThan(0);
  await log.hover();
  await page.mouse.wheel(0, -220);
  await expect
    .poll(() => log.evaluate((element) => element.scrollTop))
    .toBeLessThan(scrollTop);
  expect(await page.evaluate(() => scrollY)).toBe(0);
  await log.evaluate((node) => {
    node.scrollTop = 40;
  });
  await page.getByRole("button", { name: "目标", exact: true }).click();
  await page.evaluate(async () => {
    const path =
      performance
        .getEntriesByType("resource")
        .find(
          (e) =>
            new URL(e.name).pathname ===
            "/apps/web/src/application/match/store.ts",
        )?.name ?? "/apps/web/src/application/match/store.ts";
    const { matchStore }: typeof import("../../src/application/match/store") =
      await import(path);
    const { events } = matchStore.getState();
    matchStore.setState({
      events: [
        ...events,
        { id: (events.at(-1)?.id ?? 0) + 1, message: { kind: "reshuffled" } },
      ],
    });
  });
  await page.getByRole("button", { name: "对局", exact: true }).click();
  const unread = page.getByRole("button", { name: /有新记录/ });
  await expect(unread).toBeVisible();
  expect(await log.evaluate((node) => node.scrollTop)).toBeCloseTo(40, 0);
  await unread.click();
  await expect(unread).toHaveCount(0);
  await expect
    .poll(() =>
      log.evaluate(
        (node) => node.scrollHeight - node.clientHeight - node.scrollTop,
      ),
    )
    .toBeLessThan(2);
  await page.getByRole("button", { name: "1 号位", exact: true }).click();
  await expect(log).toContainText("一号位");
  await expect(log).not.toContainText("【八号位 ·");
  await page.getByRole("button", { name: "目标", exact: true }).click();
  await expect(page.getByText(/亮将确定阵营/)).toBeVisible();
  await page.getByRole("button", { name: "聊天", exact: true }).click();
  await page.getByRole("textbox", { name: "输入消息" }).fill("准备亮将");
  await page.getByRole("button", { name: "发送", exact: true }).click();
  await expect(page.getByRole("log", { name: "聊天" })).toContainText(
    "准备亮将",
  );
});

test("拼点记录包含双方选择和胜负", async ({ page }) => {
  await openApp(page);
  await page.getByRole("button", { name: "新建对局" }).click();
  await selectTrainingCharacters(page);
  await page.getByRole("button", { name: "开始训练" }).click();
  const log = page.getByRole("log");
  await expect(log).toBeVisible();
  await page.evaluate(async () => {
    const path =
      performance
        .getEntriesByType("resource")
        .find(
          (e) =>
            new URL(e.name).pathname ===
            "/apps/web/src/application/match/store.ts",
        )?.name ?? "/apps/web/src/application/match/store.ts";
    const { matchStore }: typeof import("../../src/application/match/store") =
      await import(path);
    const { events } = matchStore.getState();
    matchStore.setState({
      events: [
        ...events,
        ...[5, 12, 3].map((second, index) => ({
          id: (events.at(-1)?.id ?? 0) + index + 1,
          seats: [0, 1],
          message: {
            kind: "duel" as const,
            character: { seat: 0, id: "优菈" },
            opponent: { seat: 1, id: "琴" },
            first: {
              id: 1002,
              kind: "普通攻击",
              suit: "club" as const,
              rank: 5,
            },
            second: {
              id: 1003,
              kind: "普通攻击",
              suit: "heart" as const,
              rank: second,
            },
          },
        })),
      ],
    });
  });
  await expect(log).toContainText(
    "【一号位 · 优菈】选择【♣ 5 · 普通攻击】，【二号位 · 琴】选择【♥ Q · 普通攻击】，拼点结果为【二号位 · 琴】赢，【一号位 · 优菈】输",
  );
  await expect(log).toContainText(
    "【二号位 · 琴】选择【♥ 5 · 普通攻击】，拼点平局",
  );
  await expect(log).toContainText(
    "【二号位 · 琴】选择【♥ 3 · 普通攻击】，拼点结果为【一号位 · 优菈】赢，【二号位 · 琴】输",
  );
});

test("日志中双将、元素反应和状态、积分可独立查看详情", async ({ page }) => {
  await openApp(page);
  await page.getByRole("button", { name: "新建对局" }).click();
  await selectTrainingCharacters(page);
  await page.getByRole("button", { name: "开始训练" }).click();
  const log = page.getByRole("log");
  await expect(log).toBeVisible();
  await page.evaluate(async () => {
    const path =
      performance
        .getEntriesByType("resource")
        .find(
          (e) =>
            new URL(e.name).pathname ===
            "/apps/web/src/application/match/store.ts",
        )?.name ?? "/apps/web/src/application/match/store.ts";
    const { matchStore }: typeof import("../../src/application/match/store") =
      await import(path);
    const { events } = matchStore.getState();
    matchStore.setState({
      events: [
        ...events,
        {
          id: (events.at(-1)?.id ?? 0) + 1,
          seats: [0, 1, 2, 3],

          message: {
            kind: "played",
            character: { seat: 0, id: "珊瑚宫心海", shown: 1 },
            characters: [
              { seat: 1, id: "琴", shown: 2 },
              { seat: 2, id: "莫娜 / 迪卢克", shown: 3 },
              { seat: 3, id: "可莉", shown: 0 },
            ],
            face: { id: 1000, kind: "净化重置", suit: "diamond", rank: 1 },
          },
        },
        {
          id: (events.at(-1)?.id ?? 0) + 2,
          seats: [2],
          message: {
            kind: "reacted",
            character: { seat: 2, id: "莫娜" },
            reaction: "冻结反应",
          },
        },
        {
          id: (events.at(-1)?.id ?? 0) + 3,
          message: {
            kind: "statusApplied",
            character: { seat: 0, id: "珊瑚宫心海" },
            status: "冻结状态",
          },
        },
        {
          id: (events.at(-1)?.id ?? 0) + 4,
          message: {
            kind: "pointsLost",
            character: { seat: 0, id: "珊瑚宫心海" },
            point: "生命积分",
            count: 1,
          },
        },
        {
          id: (events.at(-1)?.id ?? 0) + 5,
          seats: [0, 1],
          message: {
            kind: "convertedUse",
            character: { seat: 0, id: "优菈" },
            skill: "优雅",
            materials: [
              { id: 1001, kind: "普通攻击", suit: "diamond", rank: 5 },
            ],
            characters: [{ seat: 1, id: "琴" }],
            face: { id: 1001, kind: "闪避", suit: "diamond", rank: 5 },
          },
        },
        {
          id: (events.at(-1)?.id ?? 0) + 6,
          seats: [1],
          message: {
            kind: "discarded",
            character: { seat: 1, id: "琴" },
            count: 2,
          },
          cards: [
            { id: 1002, kind: "普通攻击", suit: "club", rank: 5 },
            { id: 1003, kind: "普通攻击", suit: "heart", rank: 12 },
          ],
        },
      ],
    });
  });
  const played =
    "【一号位 · 珊瑚宫心海 | 暗将】对【二号位 · 暗将 | 琴】【三号位 · 莫娜 | 迪卢克】【四号位 · 暗将 | 暗将】使用【♦ A · 净化重置】";
  await expect(log).toContainText(played);
  await expect(log).toContainText(
    "【二号位 · 琴】弃置 2 张牌【♣ 5 · 普通攻击】【♥ Q · 普通攻击】",
  );
  await expect(
    page.locator('[aria-live="polite"]').filter({ hasText: played }).first(),
  ).toBeVisible();
  await expect(log.getByText("♦", { exact: true }).last()).toHaveCSS(
    "color",
    "rgb(191, 22, 50)",
  );
  await expect(log).toContainText(
    "【一号位 · 优菈】发动【优雅】，将【♦ 5 · 普通攻击】当作【♦ 5 · 闪避】对【二号位 · 琴】使用",
  );
  await expect(log.getByText("♣", { exact: true }).last()).toHaveCSS(
    "color",
    "rgb(0, 0, 0)",
  );
  for (const name of ["琴", "莫娜", "迪卢克"]) {
    await log.locator("span").filter({ hasText: name }).last().hover();
    await expect(
      page.getByRole("tooltip").locator("strong").first(),
    ).toHaveText(name);
    await expect(page.getByRole("tooltip")).toContainText("HP");
    await expect(page.getByRole("tooltip").locator("p").first()).toBeVisible();
  }
  await expect(log).toContainText("【三号位 · 莫娜】发生【冻结反应】");
  await log.getByText("【冻结反应】", { exact: true }).hover();
  await expect(page.getByRole("tooltip")).toContainText("水元素和冰元素");
  await log.getByText("【冻结状态】", { exact: true }).hover();
  await expect(page.getByRole("tooltip")).toContainText("无法使用");
  await log.getByText("【生命积分】", { exact: true }).hover();
  await expect(page.getByRole("tooltip")).toContainText("HP 增加 1 点");
});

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

test("装备进入武器槽并提供可查看的技能", async ({ page }) => {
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
  await openApp(page);
  await page.getByRole("button", { name: "新建对局" }).click();
  await selectTrainingCharacters(page);
  await page.getByRole("button", { name: "开始训练" }).click();
  await page.getByRole("button", { name: "摸 0 张", exact: true }).click();

  const equipment = page.getByRole("region", { name: "装备区" });
  await expect(equipment.locator('[aria-label$="槽空置"]')).toHaveCount(5);
  const weapon = page
    .getByRole("region", { name: "卡牌区" })
    .getByRole("button", { name: /狼的末路/ });
  await expect(weapon).toContainText("装备/武器");
  await expect(weapon.getByText("♠ K")).toHaveCSS("color", "rgb(0, 0, 0)");
  await expect(weapon).toContainText("Range 3");
  await weapon.hover();
  const tip = page.getByRole("tooltip");
  await expect(tip).toContainText("如狼");
  await expect(tip.getByText("狼的末路", { exact: true })).toBeVisible();
  await expect(tip.getByText("装备/武器", { exact: true })).toBeVisible();
  await expect(tip).toContainText("♠ K");
  await expect(tip).toContainText("Range 3");
  await expect(tip.getByText("♠", { exact: true })).toHaveCSS(
    "color",
    "rgb(0, 0, 0)",
  );
  await weapon.click();
  await expect(
    page.getByRole("button", { name: "选择迪卢克为目标", exact: true }),
  ).toHaveAttribute("aria-pressed", "true");
  await page.getByRole("button", { name: "使用", exact: true }).click();

  const slot = equipment.getByRole("button", {
    name: /武器.*狼的末路.*[♠♥♣♦][A-Z\d]+/,
  });
  await expect(slot).toBeVisible();
  await page
    .getByRole("log")
    .getByText(/ · 狼的末路】/)
    .last()
    .hover();
  await expect(tip).toContainText("Range 3");
  await expect(tip).toContainText("♠ K");
  await expect(equipment.locator('[aria-label$="槽空置"]')).toHaveCount(4);
  const skill = page.getByRole("button", { name: "如狼", exact: true });
  await expect(skill).toBeVisible();
  await skill.hover();
  await expect(tip).toContainText("如狼");
});

test("8 AP 摸牌选项排成一行，悬停预览后单击摸牌", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  const key = await controller(page, "keyboard");
  await openApp(page);
  await page.getByRole("button", { name: "新建对局" }).click();
  await selectTrainingCharacters(page, "摩拉克斯");
  await page.getByRole("button", { name: "开始训练" }).click();
  const controls = page.locator('[data-guide="controls"]');
  const options = controls.getByRole("button", {
    name: /^摸 [0-8] 张$/,
  });
  await expect(options).toHaveText([
    "0",
    "1",
    "2",
    "3",
    "4",
    "5",
    "6",
    "7",
    "8",
  ]);
  const centers = (await screenBoxes(options)).map(
    (box) => (box.top + box.bottom) / 2,
  );
  expectWithin(Math.max(...centers), Math.min(...centers), tolerance.contract);
  const draw = controls.getByRole("button", { name: "摸 3 张" });
  await expect(draw).toHaveText("3");
  const tip = page.getByRole("tooltip");
  await key("ArrowRight", 15);
  await expect(tip).toHaveText("摸 1 张，剩余 7 AP");
  await draw.hover();
  await expect(tip).toHaveText("摸 3 张，剩余 5 AP");
  await page.mouse.move(0, 0);
  await expect(tip).toHaveText("摸 1 张，剩余 7 AP");
  await key("ArrowRight", 15);
  await key("ArrowRight", 15);
  await expect(tip).toHaveText("摸 3 张，剩余 5 AP");
  await expect(draw).toHaveAccessibleDescription("摸 3 张，剩余 5 AP");
  const hand = page.locator('[data-zone="hand"] button');
  const before = await hand.count();
  await draw.click();
  await expect(hand).toHaveCount(before + 3);
});
