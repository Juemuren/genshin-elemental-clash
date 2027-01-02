import { expect, test } from "@playwright/test";
import { openApp } from "./app";
import { expectCenteredMenu, screenBox, screenBoxes } from "./geometry";
import { selectTrainingCharacters, setSeed } from "./training-setup";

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
  await page
    .getByRole("button", { name: /第 1 轮.*牌堆.*\d+.*弃牌堆.*\d+.*牌堆管理/ })
    .click();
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
