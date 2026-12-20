import { expect, test } from "@playwright/test";
import { selectTrainingCharacters } from "./training-setup";

test("规则和图鉴的目录可以跳到正文，关闭后可继续对局", async ({ page }) => {
  const warnings: string[] = [];
  page.on("console", (message) => {
    if (
      message
        .text()
        .includes("is potentially unsafe when doing server-side rendering")
    ) {
      warnings.push(message.text());
    }
  });
  await page.goto("/");
  const rules = page.getByRole("button", { name: "规则", exact: true });
  await rules.click();
  const rulesDialog = page.getByRole("dialog", { name: "规则", exact: true });
  const rulesContents = rulesDialog.getByRole("navigation", { name: "目录" });
  const images = rulesDialog.locator("article img");
  await expect(images.first()).toBeAttached();
  await expect
    .poll(() =>
      images.evaluateAll((nodes) =>
        nodes.every(
          (node) => node instanceof HTMLImageElement && node.naturalWidth > 0,
        ),
      ),
    )
    .toBe(true);
  const title = rulesDialog.locator("article > :first-child");
  await expect(title).toHaveText("通用规则");
  await expect(title).toHaveCSS("margin-top", "0px");
  await rulesDialog
    .getByRole("link", { name: "冻结反应", exact: true })
    .click();
  const detail = page.getByRole("dialog", { name: "图鉴", exact: true });
  await expect(
    detail.getByRole("heading", { name: "冻结反应", exact: true }),
  ).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(detail).toBeHidden();
  await rulesContents
    .getByRole("link", { name: "国战模式结束", exact: true })
    .click();
  const ending = rulesDialog.getByRole("heading", { name: "国战模式结束" });
  await expect(ending).toBeFocused();
  await expect(ending).toBeInViewport();
  await page.keyboard.press("Escape");
  await expect(rulesDialog).toBeHidden();
  await expect(rules).toBeFocused();
  await page.getByRole("button", { name: "新建对局" }).click();

  await selectTrainingCharacters(page);
  await page.getByRole("button", { name: "开始训练" }).click();
  await page.getByRole("button", { name: "图鉴", exact: true }).click();
  const archives = page.getByRole("dialog", { name: "图鉴", exact: true });
  const archivesContents = archives.getByRole("navigation", { name: "目录" });
  await archivesContents
    .getByRole("link", { name: "木桩", exact: true })
    .click();
  await expect(
    archives.getByRole("heading", { name: "木桩", exact: true }),
  ).toBeFocused();
  await archives.getByRole("button", { name: "关闭", exact: true }).click();
  await expect(archives).toBeHidden();
  await expect(
    page.getByRole("button", { name: "暂停", exact: true }),
  ).toBeVisible();
  expect(warnings).toEqual([]);
});

test.describe("移动端横屏弹窗", () => {
  test.use({ hasTouch: true, viewport: { width: 390, height: 844 } });

  test("规则、图鉴和模式说明随游戏旋转并保持在屏幕内", async ({ page }) => {
    await page.goto("/");
    for (const name of ["规则", "图鉴", "模式规则"]) {
      if (name === "模式规则") {
        await page.getByRole("button", { name: "新建对局" }).tap();
      }
      await page.getByRole("button", { name, exact: true }).tap();
      const dialog = page.getByRole("dialog");
      await expect(dialog).toBeVisible();
      await expect(dialog).toBeInViewport({ ratio: 0.99 });
      const header = await dialog.locator("header").first().boundingBox();
      expect(header?.height).toBeGreaterThan(600);
      await dialog.getByRole("button").first().tap();
      await expect(dialog).toBeHidden();
    }
  });
});
