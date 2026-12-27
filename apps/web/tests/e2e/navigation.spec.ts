import { expect, test } from "@playwright/test";
import { openApp } from "./app";
import { controller } from "./controls";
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
  const top = await article.evaluate((node) => node.scrollTop);
  await press("ArrowUp");
  await expect
    .poll(() => article.evaluate((node) => node.scrollTop))
    .toBeLessThan(top);
});
