import { expect, test } from "@playwright/test";
import { openApp } from "./app";
import { controller } from "./controls";
import { startEightPlayerMatch } from "./eight-player-setup";
import { expectWithin, screenBox, screenBoxes, tolerance } from "./geometry";
import { expectTouchTarget } from "./panel-layout";
import { selectTrainingCharacters } from "./training-setup";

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
            "/apps/web/src/features/session/store.ts",
        )?.name ?? "/apps/web/src/features/session/store.ts";
    const { matchStore }: typeof import("../../src/features/session/store") =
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
        player: {
          ...game.player,
          fighter: {
            ...game.player.fighter,
            points: { ...game.player.fighter.points, 限定积分: 2, 磨损积分: 1 },
            piles: { ...game.player.fighter.piles, 蓄力: cards.slice(7) },
          },
        },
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
    const player = page.locator('footer [data-guide="fighter"]');
    const log = await screenBox(page.locator('[data-guide="log"]'));
    const pile = await screenBox(
      player.getByRole("button", { name: "蓄力[1]" }),
    );
    const count = await screenBox(
      player.getByRole("button", { name: /^手牌 \d+$/ }),
    );
    const portrait = await screenBox(player.locator("[data-fighter]"));
    expect(pile.top).toBeGreaterThanOrEqual(log.bottom);
    expect(count.top).toBeGreaterThanOrEqual(pile.bottom);
    expect(portrait.top).toBeGreaterThanOrEqual(count.bottom);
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
  const emptySlots = equipment.getByRole("img", { name: /槽空置$/ });
  await expect(emptySlots).toHaveCount(5);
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
  await expect(emptySlots).toHaveCount(4);
  const skill = page.getByRole("button", { name: "如狼", exact: true });
  await expect(skill).toBeVisible();
  await skill.hover();
  await expect(tip).toContainText("如狼");
});

test("窄窗口缩放后仍可点按训练局的密集控件", async ({ page }) => {
  await openApp(page);
  await page.getByRole("button", { name: "新建对局" }).click();
  await selectTrainingCharacters(page);
  await page.getByRole("button", { name: "开始训练" }).click();
  await page.getByRole("button", { name: "摸 0 张" }).waitFor();
  await page.setViewportSize({ width: 320, height: 640 });
  await expect(
    page.getByRole("button", { name: "暂停", exact: true }),
  ).toBeInViewport({ ratio: 0.99 });
  for (const name of ["设置", "暂停", "摸 0 张", "对局", "全"]) {
    await expectTouchTarget(
      page.getByRole("button", { name, exact: true }),
      24,
    );
  }
  await expectTouchTarget(page.getByRole("button", { name: /牌堆管理/ }), 24);
  await expectTouchTarget(page.locator('[data-region="skills"]').first(), 24);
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
