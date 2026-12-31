import { expect, type Locator, type Page, test } from "@playwright/test";
import { panelContracts } from "../../src/shared/styles/contracts";
import { openApp } from "./app";
import { assignGenerals } from "./general-selection";
import { expectWithin, screenBox, tolerance } from "./geometry";
import {
  expectDialogFieldSpacing,
  expectPanelLayout,
  expectTouchTarget,
} from "./panel-layout";

test.use({ hasTouch: true });

async function expectCharacterDetail(
  page: Page,
  detail: Locator,
  confirm: Locator,
) {
  await expect(detail).toHaveCSS("border-inline-end-width", "0px");
  await expect(detail).toHaveCSS("border-block-start-width", "0px");
  await expect(detail).toHaveCSS("border-block-end-width", "0px");
  await expect(detail).toHaveCSS(
    "border-inline-start-width",
    (await detail.getAttribute("data-paginated")) === "true" ? "0px" : "1px",
  );
  await expectPanelLayout(page, {
    kind: "reading",
    body: detail.locator("dl").locator(".."),
    action: confirm,
    text: detail.locator("dd").first(),
    minFontSize: 14,
    minLines: panelContracts.picker.bodyLines,
    last: detail.locator("dd").last(),
  });
  await expectTouchTarget(confirm);
}

async function expectChoiceTargets(cards: Locator, slots: Locator) {
  for (const card of await cards.all()) await expectTouchTarget(card);
  const size = await cards
    .locator("img")
    .first()
    .evaluate((el) => {
      const style = getComputedStyle(el);
      return [Number.parseFloat(style.width), Number.parseFloat(style.height)];
    });
  for (const side of size) expectWithin(side, 20, tolerance.contract);
  for (const slot of await slots.all()) await expectTouchTarget(slot);
}

for (const ratio of ["4:3", "16:9", "21:9"]) {
  test(`小屏国战选角在 ${ratio} 下可阅读技能并旋转后重新分配副将`, async ({
    page,
  }) => {
    await page.setViewportSize({ width: 568, height: 320 });
    await openApp(page);
    const button = (name: string) =>
      page.getByRole("button", { name, exact: true });
    await button("设置").tap();
    await page.getByRole("combobox", { name: "宽高比" }).tap();
    await page.getByRole("option", { name: ratio, exact: true }).tap();
    await button("关闭").tap();
    await button("新建对局").tap();
    await button("国战模式").tap();
    await button("填满人机").tap();
    await button("无为人机").tap();
    await button("开始对局").tap();
    await assignGenerals(page, "tap");
    const confirm = page.getByRole("button", { name: "确认选角" });
    const cards = page
      .getByRole("region", { name: "选择角色" })
      .getByRole("button");
    const slots = page.getByRole("button", { name: /^(主将|副将)$/ });
    const selected = page
      .getByRole("region", { name: "选择角色" })
      .locator('button[aria-pressed="true"]');
    const detail = page.getByRole("complementary");
    const backToList = page.getByRole("button", { name: "返回角色列表" });
    for (const size of [
      { width: 568, height: 320 },
      { width: 320, height: 568 },
    ]) {
      await page.setViewportSize(size);
      await expectChoiceTargets(cards, slots);
      await expectTouchTarget(
        page.getByRole("button", { name: /^移出/ }).first(),
      );
      await selected.tap();
      await expectCharacterDetail(page, detail, confirm);
      await backToList.tap();
      await expect(selected).toBeFocused();
    }
    const main = button("主将");
    const deputy = button("副将");
    const [name] = await main.locator("span").allTextContents();
    if (!name) throw new Error("缺少主将名称");
    await main.tap();
    await expect(detail).toContainText(name);
    await backToList.tap();
    await expect(main).toContainText(name);
    await button("交换主副将").tap();
    await expect(deputy).toContainText(name);
    await button("移出副将").tap();
    await expect(confirm).toBeDisabled();
    await button("副将").tap();
    await expect(confirm).toBeEnabled();
    await confirm.tap();
    await expect(confirm).toBeHidden();
  });
}
for (const [width, height] of [
  [568, 320],
  [667, 375],
  [844, 390],
] as const) {
  test(`训练选角在 ${width} × ${height} 横屏和旋转后可阅读技能并确认`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height });
    await openApp(page);
    await page.getByRole("button", { name: "新建对局" }).tap();
    await page.getByRole("button", { name: "选择角色" }).first().tap();
    const dialog = page.getByRole("dialog", { name: "选择玩家角色" });
    await expect(dialog.getByRole("combobox")).toHaveCount(2);
    await expect(dialog.getByRole("searchbox")).toBeInViewport({ ratio: 1 });
    await expectDialogFieldSpacing(page);
    await dialog.getByRole("searchbox").fill("珊瑚宫心海");
    await dialog.getByRole("button", { name: /珊瑚宫心海/ }).tap();
    const detail = dialog.locator("aside");
    const confirm = dialog.getByRole("button", { name: "确认选角" });
    for (const size of [
      { width, height },
      { width: height, height: width },
    ]) {
      await page.setViewportSize(size);
      await expect(dialog).toBeInViewport({ ratio: 0.99 });
      await expectCharacterDetail(page, detail, confirm);
    }
    await confirm.tap();
    await expect(dialog).toBeHidden();
    await expect(page.getByRole("article", { name: "1 号位" })).toContainText(
      "珊瑚宫心海",
    );
  });
}

test("竖屏训练选角首帧即显示并排详情", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await openApp(page);
  await page.getByRole("button", { name: "新建对局" }).tap();
  const open = page.getByRole("button", { name: "选择角色" }).first();
  // 从点击事件开始采样，等待 tap 返回后再查询可能错过第一帧。
  const sample = await open.evaluateHandle((button) => {
    const frames: boolean[] = [];
    function read() {
      const dialog = document.querySelector("dialog:modal");
      frames.push(
        Boolean(dialog?.querySelector("aside")?.getClientRects().length),
      );
      if (frames.length < 3) requestAnimationFrame(read);
    }
    button.addEventListener("click", () => requestAnimationFrame(read), {
      once: true,
    });
    return frames;
  });
  await open.tap();
  await expect.poll(() => sample.jsonValue()).toEqual([true, true, true]);
});

test("小屏训练选角展开多级势力筛选后仍可阅读和确认", async ({ page }) => {
  await page.setViewportSize({ width: 568, height: 320 });
  await openApp(page);
  const button = (name: string) =>
    page.getByRole("button", { name, exact: true });
  await button("新建对局").tap();
  await button("选择角色").first().tap();
  const dialog = page.getByRole("dialog", { name: "选择玩家角色" });
  const cards = dialog
    .getByRole("region", { name: "选择角色" })
    .getByRole("button");
  const total = await cards.count();
  await dialog.getByRole("combobox", { name: "势力" }).tap();
  const tree = dialog.getByRole("tree", { name: "势力" });
  await expect(tree).toBeVisible();
  await tree.locator("[data-toggle]").first().tap();
  for (const item of await tree.getByRole("treeitem").all()) {
    await expectTouchTarget(item);
  }
  await tree.getByRole("treeitem", { name: "璃月" }).tap();
  await expect(tree).toBeHidden();
  await expect(dialog.getByRole("combobox", { name: "势力" })).toHaveText(
    "璃月",
  );
  await expect.poll(() => cards.count()).toBeLessThan(total);
  await expectTouchTarget(cards.first());
  await cards.first().tap();
  const detail = dialog.locator("aside");
  const confirm = dialog.getByRole("button", { name: "确认选角" });
  await expectCharacterDetail(page, detail, confirm);
  await dialog.getByRole("combobox", { name: "神之眼属性" }).tap();
  const visions = dialog.getByRole("listbox", { name: "神之眼属性" });
  await expectTouchTarget(visions.getByRole("option").first());
  await page.keyboard.press("Escape");
  await expect(visions).toBeHidden();
  await expect(confirm).toBeEnabled();
  await confirm.tap();
  await expect(dialog).toBeHidden();
});

test("训练选角在紧凑布局切换点前后都保持可读和可确认", async ({ page }) => {
  // 测量选角面板之外占用的高度，避免依赖不同平台字体和边框的固定像素差。
  const sampleHeight = panelContracts.picker.minHeight + 100;
  await page.setViewportSize({ width: 844, height: sampleHeight });
  await openApp(page);
  await page.getByRole("button", { name: "新建对局" }).tap();
  await page.getByRole("button", { name: "选择角色" }).first().tap();
  const dialog = page.getByRole("dialog", { name: "选择玩家角色" });
  await dialog.getByRole("searchbox").fill("珊瑚宫心海");
  await dialog.getByRole("button", { name: /珊瑚宫心海/ }).tap();
  const detail = dialog.locator("aside");
  const picker = detail.locator("xpath=../..");
  const confirm = dialog.getByRole("button", { name: "确认选角" });
  await expect(detail).toBeVisible();
  const sample = await picker.evaluate((el) => el.clientHeight);
  const offset = sampleHeight - sample;
  const base = panelContracts.picker.minHeight + offset;
  for (const height of [base - 1, base, base + 1]) {
    await page.setViewportSize({ width: 844, height });
    await expect
      .poll(() => picker.evaluate((el) => el.clientHeight))
      .toBe(height - offset);
    await expect(dialog).toBeInViewport({ ratio: 0.99 });
    await expectCharacterDetail(page, detail, confirm);
  }
});

test("选角在并排与分页切换点前后保持一致", async ({ page }) => {
  const viewportHeight = 320;
  await page.setViewportSize({ width: 700, height: viewportHeight });
  await openApp(page);
  await page.getByRole("button", { name: "新建对局" }).tap();
  await page.getByRole("button", { name: "选择角色" }).first().tap();
  const dialog = page.getByRole("dialog", { name: "选择玩家角色" });
  const region = dialog.getByRole("region", { name: "选择角色" });
  const cards = region.getByRole("button");
  const picker = region.locator("xpath=../../..");
  const width = await picker.evaluate((el) => el.clientWidth);
  const chrome = 700 - width;
  const threshold = panelContracts.picker.minWidth + chrome;
  const backToList = dialog.getByRole("button", { name: "返回角色列表" });
  await page.setViewportSize({
    width: threshold - 1,
    height: viewportHeight,
  });
  await expect(dialog.locator("aside")).toHaveCount(0);
  await expect(backToList).toHaveCount(0);
  await cards.first().tap();
  const detail = dialog.locator("aside");
  await expect(detail).toBeVisible();
  const confirm = dialog.getByRole("button", { name: "确认选角" });
  await expectCharacterDetail(page, detail, confirm);
  await backToList.tap();
  await expect(cards.first()).toBeFocused();
  // 从列表中部进入详情再返回，保留滚动位置并恢复卡片焦点。
  await region.evaluate((el) => {
    el.scrollTop = 120;
  });
  const target = region.getByRole("button").nth(4);
  const regionBox = await screenBox(region);
  const targetBox = await screenBox(target, "缺少角色卡片");
  await region.evaluate((el, delta) => {
    el.scrollTop += delta;
  }, targetBox.top - regionBox.top);
  const scroll = await region.evaluate((el) => el.scrollTop);
  expect(scroll).toBeGreaterThan(0);
  await target.evaluate((el) => (el as HTMLElement).click());
  await expect(detail).toBeVisible();
  await backToList.tap();
  await expect.poll(() => region.evaluate((el) => el.scrollTop)).toBe(scroll);
  expect(
    await region.evaluate((el) => el.contains(document.activeElement)),
    "返回后焦点在卡片列表内",
  ).toBe(true);
  await page.setViewportSize({ width: threshold, height: viewportHeight });
  await expect(detail).toBeVisible();
  await expect(backToList).toHaveCount(0);
  await expect(cards.first()).toBeVisible();
});
