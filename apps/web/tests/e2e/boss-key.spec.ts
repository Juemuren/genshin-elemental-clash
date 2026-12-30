import { expect, test } from "@playwright/test";
import { openApp, reloadApp } from "./app";
import { screenBox } from "./geometry";

test("老板键独立录制、持久化并替换当前历史记录", async ({ page }) => {
  const url = "https://office.example/report";
  await page.route(url, (route) => route.fulfill({ body: "Office" }));
  await openApp(page);
  await page.getByRole("button", { name: "设置", exact: true }).click();
  const settings = page.getByRole("dialog", { name: "设置", exact: true });
  await settings.getByRole("tab", { name: "操作" }).click();
  const toggle = settings.getByRole("checkbox", { name: "老板键" });
  const configure = settings.getByRole("button", { name: "老板键配置" });
  await expect(configure).toBeDisabled();
  await expect(toggle).not.toBeChecked();
  await toggle.check();
  await configure.click();
  const dialog = page.getByRole("dialog", { name: "老板键配置" });
  const shortcut = dialog.getByRole("button", { name: "F4", exact: true });
  await page.keyboard.press("Tab");
  await expect(shortcut).toBeFocused();
  const outline = await shortcut.evaluate((el) => {
    const style = getComputedStyle(el);
    return (
      Number.parseFloat(style.outlineWidth) +
      Number.parseFloat(style.outlineOffset)
    );
  });
  const area = await screenBox(dialog.locator("[data-scroll]"));
  const button = await screenBox(shortcut);
  expect(button.top - area.top).toBeGreaterThanOrEqual(outline);
  expect(area.right - button.right).toBeGreaterThanOrEqual(outline);
  await shortcut.click();
  await page.keyboard.press("q");
  await expect(dialog.getByRole("alert")).toBeVisible();
  await page.keyboard.press("F8");
  await expect(dialog.getByRole("button", { name: "F8" })).toBeVisible();
  const target = dialog.getByRole("combobox", { name: "跳转目标" });
  const field = dialog.getByRole("textbox", { name: "自定义网址" });
  await expect(field).toHaveValue("https://www.microsoft365.com/");
  await field.fill("javascript:alert(1)");
  await expect(target).toContainText("自定义网址");
  const jump = dialog.getByRole("button", { name: "测试跳转" });
  await expect(jump).toBeDisabled();
  await field.fill(url);
  await expect(jump).toBeEnabled();
  await dialog.getByRole("button", { name: "关闭", exact: true }).click();
  await expect(configure).toBeVisible();
  await reloadApp(page);
  const count = await page.evaluate(() => history.length);
  await page.keyboard.press("F8");
  await expect(page).toHaveURL(url);
  expect(await page.evaluate(() => history.length)).toBe(count);
});

test("保留历史记录时可以从预设网址后退返回游戏", async ({ page }) => {
  const url = "https://docs.google.com/document/";
  await page.route(url, (route) => route.fulfill({ body: "Office" }));
  await openApp(page);
  const home = page.url();
  const settings = page.getByRole("button", { name: "设置", exact: true });
  await settings.click();
  await page.getByRole("tab", { name: "操作" }).click();
  await page.getByRole("checkbox", { name: "老板键" }).check();
  await page.getByRole("button", { name: "老板键配置" }).click();
  await page.getByRole("combobox", { name: "跳转目标" }).click();
  await page.getByRole("option", { name: /Google/ }).click();
  const replace = page.getByRole("checkbox", { name: "替换当前历史记录" });
  await page.getByRole("button", { name: /替换当前历史记录.*说明/ }).click();
  await expect(page.getByRole("tooltip")).toBeVisible();
  await expect(replace).toBeChecked();
  await replace.uncheck();
  await page.getByRole("button", { name: "测试跳转" }).click();
  await expect(page).toHaveURL(url);
  await page.goBack();
  await expect(page).toHaveURL(home);
  await expect(settings).toBeVisible();
});
