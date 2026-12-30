import { expect, type Page, test } from "@playwright/test";
import { settingSpecs } from "../../src/application/settings";
import ui from "../../src/ui/i18n/locales/zh-CN/ui.json" with { type: "json" };
import { openApp, reloadApp } from "./app";
import { controller, enableControls } from "./controls";
import {
  expectCenteredMenu,
  expectWithin,
  screenBox,
  screenBoxes,
} from "./geometry";
import {
  expectInVisibleArea,
  expectTouchTarget,
  fullscreenViewports,
} from "./panel-layout";
import { selectTrainingCharacters } from "./training-setup";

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

test("在浏览器中选择角色、发动技能、出牌并完成对局", async ({ page }) => {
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
  await expect(
    page.getByRole("heading", { name: "等待 2 号位行动…" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "跳过", exact: true }).click();
  await page.getByRole("button", { name: "摸 0 张" }).click();
  await page.getByRole("button", { name: "结束出牌" }).click();
  await page.getByRole("button", { name: "投降", exact: true }).click();
  await page.getByRole("button", { name: "确认投降" }).click();
  await expect(page.getByRole("status")).toContainText("失败");
  await expect(page.getByRole("status")).toContainText("莫娜投降");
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

async function setSeed(page: Page, seed: number) {
  await page.addInitScript((seed) => {
    crypto.getRandomValues = new Proxy(crypto.getRandomValues, {
      apply(target, receiver, [array]) {
        if (array instanceof Uint32Array && array.length === 1) {
          array[0] = seed;
          return array;
        }
        return Reflect.apply(target, receiver, [array]);
      },
    });
  }, seed);
}

test("同组选牌和指定目标可按任意顺序完成", async ({ page }) => {
  await setSeed(page, 7);
  await openApp(page);
  await page.getByRole("button", { name: "新建对局" }).click();
  await selectTrainingCharacters(page, "公子");
  await page.getByRole("button", { name: "开始训练" }).click();
  const controls = page.locator('[data-guide="controls"]');
  await controls.getByRole("button", { name: "邪眼", exact: true }).click();
  await expect(
    controls.getByRole("button", { name: "发动邪眼" }),
  ).toBeEnabled();
  await controls.getByRole("button", { name: "取消选择" }).click();
  await page
    .locator('[data-guide="fighter"]')
    .getByRole("button", { name: "邪眼", exact: true })
    .click();
  await controls.getByRole("button", { name: "发动邪眼" }).click();
  await page.getByRole("button", { name: "摸 0 张" }).click();
  const settings = page.getByRole("button", { name: "设置", exact: true });
  await settings.click();
  await page.getByRole("tab", { name: "操作" }).click();
  await page.getByRole("checkbox", { name: "自动选择目标" }).uncheck();
  await page
    .getByRole("dialog", { name: "设置" })
    .getByRole("button", { name: "关闭" })
    .click();
  await page.getByRole("button", { name: "游鲸", exact: true }).click();
  const confirm = controls.getByRole("button", {
    name: "发动游鲸",
    exact: true,
  });
  const target = page.getByRole("button", { name: "选择木桩为目标" });
  const hand = page.getByRole("region", { name: "卡牌区" });
  const enabled = hand.locator(
    'button[aria-disabled="false"][aria-pressed="false"]',
  );
  await expect(enabled).toHaveCount(4);
  await enabled.first().click();
  await expect(enabled).toHaveCount(1);
  await enabled.first().click();
  await expect(confirm).toBeDisabled();
  await target.click();
  await expect(confirm).toBeEnabled();
  await hand.getByRole("button", { pressed: true }).first().click();
  await expect(confirm).toBeDisabled();
  await hand.getByRole("button", { pressed: true }).first().click();
  await expect(enabled).toHaveCount(4);
  await enabled.last().click();
  await enabled.first().click();
  await confirm.click();
  await expect(page.getByRole("log")).toContainText(
    "【一号位 · 公子】发动【游鲸】",
  );
});

test("分配牌时可查看对局、聊天和处理离开确认，已分配的牌保持不变", async ({
  page,
}) => {
  await setSeed(page, 7);
  await enableControls(page);
  await openApp(page);
  await page.getByRole("button", { name: "新建对局" }).click();
  await selectTrainingCharacters(page);
  await page.getByRole("button", { name: "开始训练" }).click();
  await page.getByRole("button", { name: "黎明", exact: true }).click();
  await page.getByRole("button", { name: "2 AP", exact: true }).click();
  await page.getByRole("button", { name: "确认", exact: true }).click();
  const source = page
    .getByRole("region", { name: "牌堆顶 · 待分配" })
    .getByRole("button");
  const hand = page
    .getByRole("region", { name: "收入手牌" })
    .locator("[data-position] button");
  await source.first().click();
  const placed = await hand.allTextContents();
  expect(placed).toHaveLength(1);
  await source.first().hover();
  await expect(page.getByRole("tooltip")).toBeVisible();
  await page.getByRole("button", { name: "帮助", exact: true }).click();
  const help = page.getByRole("dialog", { name: "帮助" });
  await help.getByRole("button", { name: "关闭帮助" }).click();
  await expect(hand).toHaveText(placed);
  await page.getByRole("button", { name: "目标", exact: true }).click();
  await expect(page.getByRole("heading", { name: "训练模式" })).toBeVisible();
  await page.getByRole("button", { name: "聊天", exact: true }).click();
  await page.getByRole("textbox", { name: "输入消息" }).fill("正在分配牌");
  await page.getByRole("button", { name: "发送", exact: true }).click();
  await expect(page.getByRole("log", { name: "聊天" })).toContainText(
    "正在分配牌",
  );
  await page.getByRole("button", { name: "对局", exact: true }).click();
  await expect(page.getByRole("log")).toContainText("黎明");
  await expect(hand).toHaveText(placed);
  await expect(source).toHaveCount(3);
  const pause = page.getByRole("button", { name: "暂停", exact: true });
  const point = await screenBox(hand.first(), "未找到已分配的牌");
  await pause.click();
  await page.mouse.click(point.left + 10, point.top + 10);
  const resume = page.getByRole("button", { name: "继续对局" });
  await expect(resume).toBeVisible();
  await page.keyboard.press("ArrowDown");
  await expect(resume.locator("kbd").filter({ hasText: "Esc" })).toBeVisible();
  await expect(
    page.getByRole("dialog").locator(":scope > [data-command-hints]"),
  ).toHaveCount(0);
  await page.keyboard.press("Escape");
  await expect(hand).toHaveText(placed);
  await pause.click();
  await page.getByRole("button", { name: "继续对局" }).click();
  await expect(hand).toHaveText(placed);
  await expect(source).toHaveCount(3);
  await pause.click();
  await page.getByRole("button", { name: "放弃本局" }).click();
  await expect(page.getByRole("button", { name: "开始训练" })).toBeVisible();
});

test("技能消耗预览在手柄、鼠标和原生焦点间保持一致", async ({ page }) => {
  const key = await controller(page, "gamepad");
  await setSeed(page, 7);
  await openApp(page);
  await page.getByRole("button", { name: "新建对局" }).click();
  await selectTrainingCharacters(page);
  await page.getByRole("button", { name: "开始训练" }).click();
  await page.getByRole("button", { name: "黎明", exact: true }).click();
  await key("ArrowRight", 15);
  await key("ArrowLeft", 14);
  const tip = page.getByRole("tooltip");
  const one = page.getByRole("button", { name: "1 AP", exact: true });
  await expect(tip).toHaveText("消耗 1 AP，剩余 5 AP");
  const bounds = await screenBox(tip, "未显示预览或操作区");
  const panel = await screenBox(
    page.locator('[data-guide="controls"]'),
    "未显示预览或操作区",
  );
  expect(bounds.bottom).toBeLessThanOrEqual(panel.top);
  await key("ArrowRight", 15);
  await expect(tip).toHaveText("消耗 2 AP，剩余 4 AP");
  await one.hover();
  await expect(tip).toHaveText("消耗 1 AP，剩余 5 AP");
  await page.mouse.move(0, 0);
  await expect(tip).toHaveText("消耗 2 AP，剩余 4 AP");
  await page.keyboard.press("Tab");
  await one.focus();
  await expect(tip).toHaveText("消耗 1 AP，剩余 5 AP");
  await expect(one).toHaveAttribute("aria-pressed", "false");
  await expect(
    page.getByRole("button", { name: "确认", exact: true }),
  ).toBeDisabled();
});
test("黎明分槽获取和沉底，支持撤回和拖动调序", async ({ page }) => {
  await setSeed(page, 7);
  await openApp(page);
  await page.getByRole("button", { name: "新建对局" }).click();
  await selectTrainingCharacters(page);
  await page.getByRole("button", { name: "开始训练" }).click();
  await page.getByRole("button", { name: "黎明", exact: true }).click();
  await expect(
    page.getByRole("button", { name: "确认", exact: true }),
  ).toBeDisabled();
  const oneAp = page.getByRole("button", { name: "1 AP", exact: true });
  await oneAp.click();
  await expect(oneAp).toHaveAttribute("aria-pressed", "true");
  await page.getByRole("button", { name: "2 AP", exact: true }).click();
  await page.getByRole("button", { name: "确认", exact: true }).click();
  const source = page
    .getByRole("region", { name: "牌堆顶 · 待分配" })
    .getByRole("button");
  const bottom = page.getByRole("region", { name: "置于牌堆底" });
  const ordered = bottom.locator("[data-position] button");
  const confirm = page.getByRole("button", { name: "确认分配" });
  await expect(source).toHaveCount(4);
  await expect(confirm).toBeDisabled();
  const first = await source.first().textContent();
  await source.first().dragTo(source.last());
  await expect(source.last()).toHaveText(first ?? "");
  await source.last().dragTo(source.first());
  await expect(source.first()).toHaveText(first ?? "");
  await source.first().dragTo(source.nth(1));
  await page.getByRole("button", { name: "重新分配" }).click();
  await expect(source.first()).toHaveText(first ?? "");
  await source.first().dragTo(bottom);
  await expect(ordered).toHaveCount(1);
  await source.last().click();
  await expect(ordered).toHaveCount(2);
  await source.first().dragTo(bottom, { targetPosition: { x: 5, y: 5 } });
  await expect(source).toHaveCount(2);
  await ordered.first().dragTo(ordered.last());
  await expect(ordered.last()).toHaveText(`${first}2`);
  await source.first().click();
  await source.first().click();
  await expect(confirm).toBeEnabled();
  const hand = page
    .getByRole("region", { name: "收入手牌" })
    .locator("[data-position] button");
  const before = await hand.allTextContents();
  await hand.last().dragTo(hand.first());
  await expect(hand).toHaveText(before.reverse());
  await ordered.first().click();
  await expect(confirm).toBeDisabled();
  await source.first().click();
  await confirm.click();
  await expect(
    page.getByRole("region", { name: "卡牌区" }).getByRole("button"),
  ).toHaveCount(6);
});

test("按颜色整组分配后可重新分配并选择目标", async ({ page }) => {
  await setSeed(page, 7);
  await openApp(page);
  await page.getByRole("button", { name: "新建对局" }).click();
  await selectTrainingCharacters(page, "珊瑚宫心海");
  await page.getByRole("button", { name: "开始训练" }).click();
  await page.getByRole("button", { name: "智谋", exact: true }).click();
  await page.getByRole("button", { name: "5 AP", exact: true }).click();
  await page.getByRole("button", { name: "确认", exact: true }).click();
  const panel = page.getByRole("region", { name: "展示牌" });
  const cards = panel
    .getByRole("region", { name: "已亮出的牌 · 待分配" })
    .getByRole("button");
  const total = await cards.count();
  const log = page.getByRole("log");
  await expect(log).toContainText("发动【智谋】亮出【");
  await expect(log).not.toContainText("获得");
  const own = panel.getByRole("region", { name: "收入手牌" });
  const other = panel.getByRole("region", { name: /交给其他角色/ });
  const red = await cards.filter({ hasText: /♥|♦/ }).count();
  expect(red).toBeGreaterThan(0);
  expect(red).toBeLessThan(total);
  await cards.filter({ hasText: /♥|♦/ }).first().click();
  await expect(own.locator("[data-position]")).toHaveCount(red);
  await expect(other.locator("[data-position]")).toHaveCount(total - red);
  await panel.getByRole("button", { name: "重新分配" }).click();
  await cards.filter({ hasText: /♠|♣/ }).first().click();
  await expect(own.locator("[data-position]")).toHaveCount(total - red);
  await panel.getByRole("button", { name: "确认分配" }).click();
  await expect(
    page.getByRole("button", { name: "选择木桩为目标" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "确认目标", exact: true }).click();
  await expect(log).toContainText(
    new RegExp(`珊瑚宫心海】获得 ${total - red} 张牌【[♠♣]`),
  );
  await expect(log).toContainText(new RegExp(`木桩】获得 ${red} 张牌【[♥♦]`));
  const face = log.getByText("♥ 10", { exact: true }).first();
  await expect(face).toHaveCSS("white-space", "nowrap");
  const narrow = await page.addStyleTag({
    content: '[role="log"] > div {width: 7em;}',
  });
  const card = log.getByText("【♥ 10 · 格挡】", { exact: true }).first();
  const actor = log
    .getByText("【一号位 · 珊瑚宫心海】", { exact: true })
    .first();
  const faceBox = await screenBox(face);
  for (const entity of [actor, card]) {
    const box = await screenBox(entity);
    expect(box.bottom - box.top).toBeGreaterThan(
      1.5 * (faceBox.bottom - faceBox.top),
    );
  }
  await narrow.evaluate((node) => {
    node.parentNode?.removeChild(node);
  });
  await expect(log.getByText("【智谋】", { exact: true })).toHaveCount(1);
  await page.getByRole("button", { name: "2 号位", exact: true }).click();
  await expect(log).toContainText(
    `珊瑚宫心海】发动【智谋】，【二号位 · 木桩】获得 ${red} 张牌`,
  );
});

test.describe("密集牌列", () => {
  test.use({ hasTouch: true, viewport: { width: 1280, height: 720 } });
  test.beforeEach(async ({ page }) => {
    await setSeed(page, 7);
    await openApp(page);
    await page.getByRole("button", { name: "新建对局" }).click();
    await selectTrainingCharacters(page);
    await page.getByRole("button", { name: "开始训练" }).click();
    await page.getByRole("button", { name: "黎明", exact: true }).click();
    await page.getByRole("button", { name: "6 AP", exact: true }).click();
    await page.getByRole("button", { name: "确认", exact: true }).click();
  });

  test("可在待分配区内拖动调序", async ({ page }) => {
    const panel = page.getByRole("region", { name: "展示牌" });
    const source = panel
      .getByRole("region", { name: "牌堆顶 · 待分配" })
      .getByRole("button");
    await expect(source).toHaveCount(12);
    const first = await source.first().textContent();
    await source.first().dragTo(source.nth(2));
    await expect(source.nth(2)).toHaveText(first ?? "");
  });

  test("分配牌保持单行，触屏可查看说明和滑动选牌", async ({ page }) => {
    const panel = page.getByRole("region", { name: "展示牌" });
    const source = panel
      .getByRole("region", { name: "牌堆顶 · 待分配" })
      .getByRole("button");
    await expect(source).toHaveCount(12);
    expect(
      new Set((await screenBoxes(source)).map((box) => box.top)).size,
    ).toBe(1);
    const hand = panel.getByRole("region", { name: "收入手牌" });
    await expect(hand.getByText("···")).toBeVisible();
    await panel.getByRole("button", { name: "置于牌堆底操作提示" }).tap();
    await expect(page.getByRole("tooltip")).toBeVisible();
    const help = panel.getByRole("button", { name: "黎明操作提示" });
    await expect(help).toHaveAccessibleDescription(/左右滑动/);
    const expected = await source.nth(3).textContent();
    const client = await page.context().newCDPSession(page);
    for (const [type, index] of [
      ["touchStart", 0],
      ["touchMove", 1],
      ["touchMove", 3],
      ["touchEnd", 3],
    ] as const) {
      const rect = await screenBox(source.nth(index), "未找到待分配牌");
      await client.send("Input.dispatchTouchEvent", {
        type,
        touchPoints:
          type === "touchEnd" ? [] : [{ x: rect.left + 12, y: rect.top + 40 }],
      });
    }
    await expect(hand.locator("[data-position] button")).toHaveText(
      expected ?? "",
    );
    await expect(source).toHaveCount(11);
    await expect(
      hand.getByRole("button", { name: "收入手牌 · 2", exact: true }),
    ).toBeVisible();
    await expect(
      hand.getByRole("button", { name: "收入手牌 · 6", exact: true }),
    ).toBeVisible();
    await expect(
      panel.getByRole("button", { name: "确认分配" }),
    ).toBeInViewport();
  });
});

test("训练牌堆支持查看详情、拖动、交换和取牌", async ({ page }) => {
  await openApp(page);
  await page.getByRole("button", { name: "新建对局" }).click();
  await selectTrainingCharacters(page);
  await page.getByRole("button", { name: "开始训练" }).click();
  const hand = page.locator('[data-zone="hand"] button');
  await expect(hand.first()).toBeVisible();
  const count = await hand.count();
  await page.locator('[data-zone="deck"]').click();
  const dialog = page.getByRole("dialog", { name: "牌堆管理" });
  await dialog.getByRole("button", { name: "牌堆管理操作提示" }).hover();
  await expect(page.getByRole("tooltip")).toContainText("交换位置");
  const cards = dialog.locator("[data-pile-cell] button");
  const [a, b, c] = await cards.allTextContents();
  const search = dialog.getByRole("searchbox");
  const category = dialog.getByRole("combobox");
  const names = await cards.locator("strong").allTextContents();
  const keyword = names[2];
  if (!keyword) throw new Error("牌堆缺少第三张牌");
  await cards.first().click();
  await search.fill(` ${keyword} `);
  await expect(dialog.getByRole("button", { name: "加入手牌" })).toBeDisabled();
  await expect(cards.locator("strong")).toHaveText(
    names.filter((name) => name.includes(keyword)),
  );
  await search.clear();
  await category.click();
  await expectCenteredMenu(page.getByRole("tree"));
  const basic = page.getByRole("treeitem", { name: "基本", exact: true });
  await basic.click({ position: { x: 20, y: 20 } });
  await page.getByRole("treeitem", { name: "攻击", exact: true }).click();
  await expect(cards.first()).toBeVisible();
  expect(
    (await cards.allTextContents()).every((text) => text.includes("基本/攻击")),
  ).toBe(true);
  await category.click();
  await basic.click();
  await search.fill("不存在的牌名");
  await expect(cards).toHaveCount(0);
  await search.clear();
  await expect(cards.first()).toBeVisible();
  expect(
    (await cards.allTextContents()).every((text) => text.includes("基本/")),
  ).toBe(true);
  await category.click();
  await page.getByRole("treeitem", { name: "全部类别", exact: true }).click();
  await expect(cards).toHaveCount(names.length);
  await search.hover();
  await cards.first().hover();
  await expect(page.getByRole("tooltip")).toContainText(
    (await cards.first().locator("strong").textContent()) ?? "",
  );
  await cards.first().dragTo(cards.nth(2));
  await expect(dialog.getByRole("button", { name: "加入手牌" })).toBeDisabled();
  await expect
    .poll(async () => (await cards.allTextContents()).slice(0, 3))
    .toEqual([b, c, a]);
  await cards.first().click();
  await cards.nth(2).click();
  await expect
    .poll(async () => (await cards.allTextContents()).slice(0, 3))
    .toEqual([a, c, b]);
  await cards.first().click();
  await dialog.getByRole("button", { name: "加入手牌" }).click();
  await dialog.getByRole("button", { name: /^弃牌堆/ }).click();
  await dialog.getByRole("button", { name: "关闭" }).click();
  await expect(hand).toHaveCount(count + 1);
});

test("操作偏好独立保存，键盘分配、撤回和手柄确认共用草稿", async ({ page }) => {
  await setSeed(page, 422);
  await page.addInitScript(() => {
    const buttons = Array.from({ length: 17 }, () => ({ pressed: false }));
    Object.defineProperty(navigator, "getGamepads", {
      value: () => [
        {
          mapping: "standard",
          index: 0,
          connected: true,
          buttons,
          axes: [0, 0],
        },
      ],
    });
    window.addEventListener("pad", (e) => {
      if (!buttons[0]) throw new Error("缺少手柄确认键");
      buttons[0].pressed = (e as CustomEvent<boolean>).detail;
    });
  });
  await openApp(page);
  async function settings() {
    await page.getByRole("button", { name: "设置", exact: true }).click();
    await page.getByRole("tab", { name: "操作" }).click();
  }
  await settings();
  const keyboard = page.getByRole("checkbox", { name: "键盘控制" });
  const gamepad = page.getByRole("checkbox", { name: "手柄控制" });
  const hints = page.getByRole("combobox", { name: "键位提示" });
  await expect(keyboard).not.toBeChecked();
  await expect(gamepad).not.toBeChecked();
  await expect(hints).toHaveText("无");
  await keyboard.check();
  await gamepad.check();
  await hints.click();
  await expect(page.getByRole("option")).toHaveText(
    settingSpecs.hints.values.map((key) => ui.settings[`hint_${key}`]),
  );
  await page.getByRole("option", { name: "自动", exact: true }).click();
  await page.keyboard.press("Tab");
  const footer = page.getByRole("dialog").locator("[data-command-hints]");
  await expect(footer).toBeVisible();
  await expect(hints).toBeInViewport({ ratio: 1 });
  const keys = await screenBoxes(footer.locator("kbd"));
  expect(new Set(keys.map((box) => box.top)).size).toBe(1);
  await keyboard.uncheck();
  await hints.click();
  await page.getByRole("option", { name: "手柄", exact: true }).click();
  await expect(gamepad).toBeChecked();
  await expect(keyboard).not.toBeChecked();
  await keyboard.check();
  await gamepad.check();
  await page.getByRole("checkbox", { name: "自动选择目标" }).uncheck();
  await reloadApp(page);
  await settings();
  await expect(hints).toHaveText("手柄");
  await expect(keyboard).toBeChecked();
  await expect(gamepad).toBeChecked();
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: "新建对局" }).click();
  await selectTrainingCharacters(page, "莫娜");
  await page.getByRole("button", { name: "开始训练" }).click();
  const press = (key: string) => page.keyboard.press(key);
  await expect(
    page.getByRole("heading", { name: "观星", exact: true }),
  ).toBeVisible();
  await press("Space");
  await expect(page.getByRole("heading", { name: "发动观星" })).toBeVisible();
  await press("Enter");
  const preview = page.getByRole("region", { name: "展示牌" });
  await expect(preview).toBeVisible();
  for (const key of [
    "Space",
    "ArrowDown",
    "Escape",
    "Space",
    "ArrowDown",
    "Space",
    "ArrowUp",
    "Space",
    "ArrowDown",
    "Space",
  ])
    await press(key);
  const ordered = preview.locator('[data-lane="0"] [data-position]');
  await expect(ordered).toHaveCount(2);
  const before = (await ordered.first().textContent()) ?? "";
  await press("Space");
  await press("ArrowRight");
  await expect(ordered.first()).not.toHaveText(before);
  await press("Space");
  await press("Enter");
  await expect(preview).toBeHidden();
  await page.getByRole("button", { name: "摸 0 张" }).click();
  const hand = page.getByRole("region", { name: "卡牌区" });
  const cursor = hand.locator("[data-cursor=true]");
  await expect(cursor).toHaveCount(1);
  for (let i = 0; i < (await hand.getByRole("button").count()); i++) {
    if (/普通攻击|元素攻击/.test((await cursor.textContent()) ?? "")) break;
    await press("ArrowRight");
  }
  const original = (await cursor.textContent()) ?? "";
  await press("Space");
  const target = page.getByRole("button", { name: "选择木桩为目标" });
  await expect(target).toHaveAttribute("aria-pressed", "false");
  await press("Escape");
  await expect(cursor).toHaveText(original);
  await press("e");
  await expect(page.getByText("确认结束出牌阶段？")).toBeVisible();
  await press("Escape");
  await press("Space");
  await target.click();
  await page.evaluate(() =>
    window.dispatchEvent(new CustomEvent("pad", { detail: true })),
  );
  await expect(target).toBeHidden();
  await page.evaluate(() =>
    window.dispatchEvent(new CustomEvent("pad", { detail: false })),
  );
  await expect(
    page.getByRole("img", { name: /^木桩 HP/ }),
  ).not.toHaveAccessibleName("木桩 HP 100 / 100");
});

test("单设备从主菜单到结算并返回大厅，两种输入产生相同指令", async ({
  browser,
}) => {
  test.setTimeout(90000);
  const records = [];
  for (const device of ["keyboard", "gamepad"] as const) {
    const page = await browser.newPage({
      viewport: { width: 960, height: 720 },
    });
    try {
      await setSeed(page, 422);
      const key = await controller(page, device);
      await openApp(page);
      const pick = () => key("Space", 0);
      const accept = () => key("Enter", 3);
      const down = () => key("ArrowDown", 13);
      const tab = () => key("Tab", 5);
      await tab();
      await expect(
        page.getByRole("button", { name: "新建对局" }),
      ).toBeFocused();
      await pick();
      const player = page
        .getByRole("article", { name: "1 号位" })
        .getByRole("button", { name: "选择角色" });
      await expect(player).toBeVisible();
      for (
        let n = 0;
        n < 6 &&
        !(await player.evaluate((el) => el === document.activeElement));
        n++
      )
        await tab();
      await expect(player).toBeFocused();
      await expect(player.locator("kbd")).toHaveText(
        device === "keyboard" ? "Space" : "A",
      );
      await pick();
      const grid = page.locator("[data-picker-grid]");
      await expect(grid).toBeVisible();
      const index = await grid
        .locator("button")
        .evaluateAll((nodes) =>
          nodes.findIndex((el) => el.textContent?.includes("莫娜")),
        );
      expect(index).toBeGreaterThanOrEqual(0);
      for (let i = 0; i < index; i++) await key("ArrowRight", 15);
      const reading = page.locator("[data-cursor-reading]");
      await expect(reading).toContainText("莫娜", { timeout: 2000 });
      await pick();
      await expect(reading).toContainText("已选中");
      const confirmKey = device === "keyboard" ? "Enter" : "Y";
      await expect(
        grid.locator("..").locator("[data-directions='left right up down']"),
      ).toHaveAttribute("data-device", device);
      await expect(
        page.getByRole("dialog").filter({ has: grid }),
      ).toContainText("切换区域");
      await expect(
        grid.locator("..").locator("[data-command-hints]"),
      ).toContainText("选择");
      await expect(
        page.getByRole("button", { name: "确认选角" }).locator("kbd"),
      ).toHaveText(confirmKey);
      await accept();
      await expect(player).toBeFocused();
      await expect(
        page.getByRole("button", { name: "开始训练" }).locator("kbd"),
      ).toHaveText(confirmKey);
      await accept();
      await expect(
        page.getByRole("heading", { name: "观星", exact: true }),
      ).toBeVisible();
      await pick();
      await expect(
        page.getByRole("heading", { name: "发动观星" }),
      ).toBeVisible();
      await accept();
      const distribution = page.getByRole("region", { name: "展示牌" });
      await expect(distribution).toBeVisible();
      await expect(reading).toContainText(/待分配.*第 1 张.*甜甜花酿鸡.*拿起/);
      await expect(
        page
          .locator("[data-region=distribution] [data-command-hints]")
          .filter({ hasText: "拿起" }),
      ).toBeVisible();
      await pick();
      await expect(reading).toContainText("放下");
      await down();
      await pick();
      await key("ArrowUp", 12);
      await pick();
      await down();
      await pick();
      await accept();
      await expect(page.getByRole("button", { name: "摸 0 张" })).toBeVisible();
      await pick();
      await expect(
        page.getByRole("button", { name: "结束出牌" }),
      ).toBeVisible();
      const hand = page.locator("[data-zone=hand] [data-nav-id]");
      const order = () =>
        hand.evaluateAll((nodes) =>
          nodes.map((node) => node.getAttribute("data-nav-id")),
        );
      const original = await order();
      await expect(reading).toContainText(/第 1 张.*攻击/);
      await expect(
        page.locator(
          "main > header [data-command-hints], [data-guide=hand] [data-command-hints], [data-guide=log] [data-command-hints]",
        ),
      ).toHaveCount(0);
      const hints = page.locator(
        "[data-guide=controls] > [data-command-hints]",
      );
      await expect(hints).toContainText("拿起");
      const caps = await screenBoxes(hints.locator("kbd"));
      expect(new Set(caps.map((box) => box.top)).size).toBe(1);
      expect(original.length).toBeGreaterThan(1);
      await key("r", 8);
      await key("ArrowRight", 15);
      await key("Escape", 1);
      expect(await order()).toEqual(original);
      await expect(hand.first().locator("..")).toHaveAttribute(
        "data-cursor",
        "true",
      );
      await key("r", 8);
      await key("ArrowRight", 15);
      await pick();
      expect(await order()).toEqual([
        original[1],
        original[0],
        ...original.slice(2),
      ]);
      await key("r", 8);
      await key("ArrowLeft", 14);
      await accept();
      expect(await order()).toEqual(original);
      await key("q", 2);
      await expect(page.getByRole("tooltip")).toBeVisible();
      await key("Escape", 1);
      await expect(page.getByRole("tooltip")).toBeHidden();
      await pick();
      await expect(
        page.getByRole("button", { name: "选择木桩为目标" }),
      ).toBeVisible();
      await expect(hints.filter({ hasText: "确认目标" })).toBeVisible();
      await expect(reading).toContainText(/木桩.*HP.*确认目标/);
      await expect(page.locator("main > [data-command-hints]")).toHaveCount(0);
      await tab();
      await expect(hints.filter({ hasText: "详情" })).toBeVisible();
      await tab();
      await expect(hints).toContainText("滚动");
      await key("Shift+Tab", 4);
      await key("Shift+Tab", 4);
      await expect(hints.filter({ hasText: "确认目标" })).toBeVisible();
      await pick();
      await expect(
        page.getByRole("img", { name: /^木桩 HP/ }),
      ).not.toHaveAccessibleName("木桩 HP 100 / 100");
      await expect(
        page.getByRole("button", { name: "结束出牌" }).locator("kbd"),
      ).toHaveText(device === "keyboard" ? "E" : "RT");
      await key("e", 7);
      await accept();
      await expect(
        page.getByRole("heading", { name: "观星", exact: true }),
      ).toBeVisible();
      await down();
      await pick();
      await expect(page.getByRole("button", { name: "摸 0 张" })).toBeVisible();
      await pick();
      await expect(
        page.getByRole("button", { name: "结束出牌" }),
      ).toBeVisible();
      await expect(
        page.getByRole("button", { name: "结束出牌" }).locator("kbd"),
      ).toHaveText(device === "keyboard" ? "E" : "RT");
      await key("e", 7);
      await accept();
      await expect(
        page.getByRole("button", { name: "投降", exact: true }),
      ).toBeVisible();
      const surrender = page
        .locator("[data-cursor=true]")
        .filter({ hasText: "投降" });
      for (let i = 0; i < 15 && !(await surrender.count()); i++) await tab();
      await expect(surrender).toBeVisible();
      await pick();
      await expect(
        page.getByRole("button", { name: "确认投降" }),
      ).toBeVisible();
      await accept();
      await expect(page.getByText("失败", { exact: true })).toBeVisible();
      await key("Escape", 1);
      await expect(
        page.getByRole("button", { name: "开始训练" }),
      ).toBeVisible();
      const commands = await page.evaluate(() => {
        const key = Object.keys(localStorage).find((key) =>
          key.startsWith("clash:records:"),
        );
        if (!key) throw new Error("没有已完成的对局");
        return JSON.parse(localStorage.getItem(key) ?? "").snapshot.record
          .commands;
      });
      expect(
        commands.filter(
          (command: { action?: { kind: string } }) =>
            command.action?.kind === "play",
        ),
      ).toHaveLength(1);
      expect(
        commands.filter(
          (command: { action?: { kind: string } }) =>
            command.action?.kind === "surrender",
        ),
      ).toHaveLength(1);
      records.push(commands);
      await key("Escape", 1);
      await expect(
        page.getByRole("button", { name: "新建对局" }),
      ).toBeVisible();
      await tab();
      await key("ArrowLeft", 14);
      await expect(
        page.getByRole("button", { name: "对局记录" }),
      ).toBeFocused();
      await pick();
      const watch = page.getByRole("button", { name: /回放/ }).last();
      await expect(watch).toBeVisible();
      for (
        let n = 0;
        n < 5 && !(await watch.evaluate((el) => el === document.activeElement));
        n++
      )
        await tab();
      await expect(watch).toBeFocused();
      await pick();
      const slider = page.getByRole("slider");
      await expect(slider).toHaveValue("0");
      await expect(
        page
          .getByRole("button", { name: "下一步", exact: true })
          .locator("kbd"),
      ).toHaveText("→");
      await expect(page.locator("main > [data-command-hints]")).toHaveCount(0);
      await key("ArrowRight", 15);
      await expect(slider).toHaveValue("1");
      await key("ArrowLeft", 14);
      await expect(slider).toHaveValue("0");
      await key("Escape", 1);
      await expect(slider).toHaveCount(0);
    } finally {
      await page.close();
    }
  }
  expect(records[0]).toEqual(records[1]);
});
test.describe("全屏触摸出牌", () => {
  test.use({
    hasTouch: true,
    isMobile: true,
    viewport: fullscreenViewports[0],
  });
  test("横屏和模拟横屏可以取消并重新出牌", async ({ page }) => {
    await setSeed(page, 422);
    await openApp(page);
    const button = (name: string) =>
      page.getByRole("button", { name, exact: true });
    await button("新建对局").tap();
    await selectTrainingCharacters(page);
    await button("开始训练").tap();
    await button("摸 0 张").tap();
    const attack = page
      .locator("[data-zone=hand]")
      .getByRole("button", { name: /普通攻击|元素攻击/ })
      .first();
    const use = button("使用"),
      cancel = button("取消选择");
    for (const size of fullscreenViewports) {
      await page.setViewportSize(size);
      await expect(page.locator("main")).toHaveAttribute(
        "data-rotated",
        String(size.width < size.height),
      );
      await attack.tap();
      await expect(use).toBeEnabled();
      for (const control of [use, cancel]) {
        await expectInVisibleArea(control, "出牌操作");
        await expectTouchTarget(control, 28);
      }
      await cancel.tap();
      await expect(cancel).toBeHidden();
    }
    await attack.tap();
    await use.tap();
    await expect(
      page.getByRole("img", { name: /^木桩 HP/ }),
    ).not.toHaveAccessibleName("木桩 HP 100 / 100");
  });
});
