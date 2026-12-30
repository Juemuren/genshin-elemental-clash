import { expect, test } from "@playwright/test";
import { openApp } from "./app";
import { startEightPlayerMatch } from "./eight-player-setup";
import {
  expectWithin,
  screenBox,
  screenBoxes,
  screenSize,
  tolerance,
} from "./geometry";
import { selectTrainingCharacters } from "./training-setup";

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
