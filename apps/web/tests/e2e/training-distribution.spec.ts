import { expect, test } from "@playwright/test";
import labels from "../../src/features/settings/locales/zh-CN.json" with {
  type: "json",
};
import { settingSpecs } from "../../src/game/preferences";
import { openApp, reloadApp } from "./app";
import { enableControls } from "./controls";
import { screenBox, screenBoxes } from "./geometry";
import { selectTrainingCharacters, setSeed } from "./training-setup";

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
  const other = panel.getByRole("region", { name: /交给其它角色/ });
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
      if (!buttons[3]) throw new Error("缺少手柄确认键");
      buttons[3].pressed = (e as CustomEvent<boolean>).detail;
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
    settingSpecs.hints.values.map((key) => labels[`hint_${key}`]),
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
