import { expect, test } from "@playwright/test";
import { openApp } from "./app";
import { controller } from "./controls";
import { screenBox } from "./geometry";
import { expectHintRow } from "./panel-layout";
import { selectTrainingCharacters } from "./training-setup";

test("手柄断线重连不会确认，嵌套弹窗逐层归还焦点", async ({ page }) => {
  const pad = await controller(page, "gamepad");
  await openApp(page);
  await pad("Shift+Tab", 4);
  await expect(
    page.getByRole("button", { name: "规则", exact: true }),
  ).toBeFocused();
  await pad("ArrowRight", 15);
  await pad("ArrowRight", 15);
  const about = page.getByRole("button", { name: "关于", exact: true });
  await expect(about).toBeFocused();
  await page.evaluate(async () => {
    const frame = () =>
      new Promise((resolve) => requestAnimationFrame(resolve));
    window.dispatchEvent(new CustomEvent("connection", { detail: false }));
    window.dispatchEvent(
      new CustomEvent("padButton", { detail: { index: 0, pressed: true } }),
    );
    await frame();
    window.dispatchEvent(new CustomEvent("connection", { detail: true }));
    await frame();
    await frame();
    window.dispatchEvent(
      new CustomEvent("padButton", { detail: { index: 0, pressed: false } }),
    );
    await frame();
  });
  await expect(page.locator("dialog[open]")).toHaveCount(0);
  await pad("Space", 0);
  const downloads = page.getByRole("button", { name: "资源下载" });
  await expect(downloads).toBeVisible();
  await pad("Tab", 5);
  for (
    let i = 0;
    i < 8 &&
    !(await downloads.evaluate((node) => document.activeElement === node));
    i++
  )
    await pad("ArrowRight", 15);
  await expect(downloads).toBeFocused();
  await pad("Space", 0);
  await expect(page.locator("dialog[open]")).toHaveCount(2);
  await pad("Escape", 1);
  await expect(downloads).toBeFocused();
  await pad("Escape", 1);
  await expect(about).toBeFocused();
});

test("手柄屏幕键盘可以取消和提交，牌堆能撤销拿起并按位置插入", async ({
  page,
}) => {
  const pad = await controller(page, "gamepad");
  await openApp(page);
  await page.getByRole("button", { name: "新建对局" }).click();
  await selectTrainingCharacters(page);
  await page.getByRole("button", { name: "开始训练" }).click();
  await page.locator('[data-zone="deck"]').click();
  const dialog = page.getByRole("dialog", { name: "牌堆管理" });
  const field = dialog.getByRole("searchbox");
  await expect(field).toBeVisible();
  await pad("Tab", 5);
  for (
    let i = 0;
    i < 6 && !(await field.evaluate((node) => document.activeElement === node));
    i++
  )
    await pad("ArrowRight", 15);
  await expect(field).toBeFocused();
  await pad("Space", 0);
  await expect(page.locator("dialog:modal")).toBeVisible();
  const hints = dialog.locator("[data-region=take] [data-command-hints]");
  const submit = page.locator("dialog:modal [data-confirm] kbd");
  await expect(submit).toBeInViewport({ ratio: 1 });
  await expect(submit).toHaveText("Y");
  await pad("Space", 0);
  await pad("Escape", 1);
  await expect(field).toHaveValue("");
  await expect(field).toBeFocused();
  await pad("Space", 0);
  await pad("Space", 0);
  await pad("Enter", 3);
  await expect(field).toHaveValue("1");
  await pad("Space", 0);
  await pad("Tab", 5);
  await pad("Space", 0);
  await pad("Enter", 3);
  await expect(field).toHaveValue("");
  const cards = dialog.locator("[data-pile-cell] button");
  const [a, b, c] = await cards.allTextContents();
  await pad("Tab", 5);
  await expect(cards.first()).toBeFocused();
  await pad("Space", 0);
  await pad("Escape", 1);
  await expect(cards.first()).toHaveAttribute("aria-pressed", "false");
  await pad("Space", 0);
  await pad("ArrowRight", 15);
  await pad("ArrowRight", 15);
  await expect(hints).toContainText("Y插入");
  await expect(hints).toContainText("A交换");
  await pad("Enter", 3);
  await expect
    .poll(async () => (await cards.allTextContents()).slice(0, 3))
    .toEqual([b, c, a]);
});

test("键盘检索目录时保留文本，退出编辑后跳到条目和滚动正文", async ({
  page,
}) => {
  await openApp(page);
  const press = (code: string) => page.keyboard.press(code);
  await press("Shift+Tab");
  await press("ArrowRight");
  await press("Space");
  const dialog = page.getByRole("dialog", { name: "图鉴" });
  const input = dialog.getByRole("searchbox");
  await expect(input).toBeVisible();
  await press("Tab");
  await expect(input).toBeFocused();
  await press("Space");
  const hints = page.locator("[data-command-hints]");
  await expect(hints).toContainText("退出编辑");
  await page.keyboard.type("wasd qe");
  await expect(input).toHaveValue("wasd qe");
  await press("Control+a");
  await page.keyboard.insertText("木桩");
  await press("Escape");
  await press("Tab");
  await expect(
    dialog
      .getByRole("navigation")
      .getByRole("link", { name: "木桩", exact: true }),
  ).toBeFocused();
  await press("Space");
  await expect(
    dialog.getByRole("heading", { name: "木桩", exact: true }),
  ).toBeFocused();
  await press("Tab");
  const article = dialog.locator("article");
  await expect(article).toBeFocused();
  await expect(hints).toContainText("滚动");
  const top = await article.evaluate((node) => node.scrollTop);
  await press("ArrowUp");
  await expect
    .poll(() => article.evaluate((node) => node.scrollTop))
    .toBeLessThan(top);
});

test("主菜单、设置与大厅提示跟随设备和顶层焦点", async ({ page }) => {
  const pad = await controller(page, "gamepad");
  await openApp(page);
  const hints = page.locator("[data-command-hints]");
  await expect(hints).toBeInViewport({ ratio: 1 });
  await expect(hints).toContainText("Shift+Tab/Tab切换区域");
  await expect(
    page.getByRole("button", { name: "新建对局" }).locator("kbd"),
  ).toHaveText("Space");
  await expect(page.locator("main > [data-command-hints]")).toHaveCount(0);
  await pad("Shift+Tab", 4);
  await expect(hints).toContainText("LB/RB切换区域");
  await pad("ArrowLeft", 14);
  await pad("Space", 0);
  const dialog = page.getByRole("dialog", { name: "设置" });
  await expect(dialog).toBeVisible();
  await expect(dialog.locator("[data-command-hints]")).toContainText(
    "切换区域",
  );
  await expect(dialog.locator("[data-command-hints]")).toContainText("B返回");
  const footer = await screenBox(hints);
  expect(footer.top).toBeGreaterThan(
    (await screenBox(dialog.getByRole("tablist"))).bottom,
  );
  await expect(hints).toBeInViewport({ ratio: 1 });
  await page.keyboard.press("Tab");
  await expect(hints).toContainText("Esc返回");
  await page.keyboard.press("Tab");
  await page.keyboard.press("Space");
  await expect(page.getByRole("listbox")).toBeVisible();
  await expect(hints).toBeHidden();
  await expect(page.getByRole("listbox").locator("kbd")).toHaveCount(0);
  await page.keyboard.press("Escape");
  await expect(hints).toBeVisible();
  expect(await screenBox(hints)).toEqual(footer);
  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();
  await page.keyboard.press("Tab");
  await page.keyboard.press("Space");
  await expect(page.locator("main")).toHaveAttribute("data-scene", "lobby");
  await expect(hints).toContainText("Esc返回");
  await expect(hints).toContainText("Space选择");
  await page.getByRole("button", { name: "设置", exact: true }).click();
  await expect(hints).toHaveCount(0);
});
test("关闭键位提示后仍可导航", async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("control-hints", "none"));
  await openApp(page);
  await page.keyboard.press("Tab");
  await expect(page.getByRole("button", { name: "新建对局" })).toBeFocused();
  await expect(page.locator("[data-command-hints]")).toHaveCount(0);
});

for (const device of ["keyboard", "gamepad"] as const) {
  test(`${device} 面板提示保持单行，联机导航不挤压按钮`, async ({ page }) => {
    await page.addInitScript(
      (d) => localStorage.setItem("control-hints", d),
      device,
    );
    const button = (name: string) =>
      page.getByRole("button", { name, exact: true });
    await openApp(page);
    const menu = page.locator("[data-command-hints]");
    await expect(menu.locator("[data-directions='up down']")).toHaveAttribute(
      "data-device",
      device,
    );
    await button("关于").click();
    const panel = page.locator("dialog[open]").last();
    await expect(
      panel.locator("[data-directions='left right'] svg"),
    ).toBeVisible();
    await expect(panel).not.toContainText("切换区域");
    await expectHintRow(page.locator("dialog[open]").last());
    await button("资源下载").click();
    await expectHintRow(page.locator("dialog[open]").last());
    await expect(panel).not.toContainText("切换区域");
    await openApp(page);
    await button("局域网联机").click();
    await button("加入房间").click();
    const nav = page.locator("[data-region=connection]");
    await expectHintRow(nav);
    expect(
      (await screenBox(nav.getByRole("button"))).bottom,
    ).toBeLessThanOrEqual(
      (await screenBox(nav.locator("[data-command-hints]"))).top,
    );
    await button("手动交换").click();
    await expectHintRow(page.locator("dialog[open]").last());
    await openApp(page);
    await button("新建对局").click();
    await selectTrainingCharacters(page);
    await button("开始训练").click();
    await button("帮助").click();
    await expectHintRow(page.getByRole("dialog", { name: "帮助" }));
    await expect(page.getByRole("dialog", { name: "帮助" })).not.toContainText(
      "切换区域",
    );
  });
}
