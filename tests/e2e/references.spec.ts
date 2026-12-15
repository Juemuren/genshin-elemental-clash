import { expect, test } from "@playwright/test";
import { selectTrainingCharacters } from "./training-setup";

test("规则和图鉴的目录可以跳到正文，关闭后可继续对局", async ({ page }) => {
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
  await expect(rulesDialog.locator("article > :first-child")).toHaveText(
    "通用规则",
  );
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
});
