import { expect, test } from "@playwright/test";
import { font } from "../../../../assets/fonts";
import { openApp } from "./app";
import { screenBox, screenBoxes, screenSize } from "./geometry";

test("主菜单进入大厅，返回后保留模式选择", async ({ page }) => {
  await openApp(page);
  const start = page.getByRole("button", { name: "新建对局" });
  const duel = page.getByRole("button", { name: "单挑模式", exact: true });
  await expect(duel).toBeHidden();
  await start.click();
  await duel.click();
  const brand = page.locator("header[data-home] > strong");
  await expect(brand).toHaveText("原神杀");
  await expect(brand.locator("svg")).toBeVisible();
  await page.getByRole("button", { name: "返回主菜单" }).click();
  await expect(duel).toBeHidden();
  await start.click();
  await expect(duel).toHaveAttribute("aria-pressed", "true");
});

test("关于弹窗用独立弹窗显示安装指南并处理一次性安装提示", async ({ page }) => {
  await openApp(page);
  const about = page.getByRole("button", { name: "关于" });
  await expect(about).toHaveText("关于");
  await about.click();
  const dialog = page.getByRole("dialog", { name: "关于" });
  const guide = page.getByRole("dialog", { name: "安装指南" });
  const install = dialog.getByRole("button", { name: "安装应用" });
  await expect(guide).toBeHidden();
  await install.click();
  await expect(guide.getByText(/Safari/)).toBeVisible();
  await guide.getByRole("button", { name: "关闭" }).click();
  await expect(guide).toBeHidden();
  for (const outcome of ["dismissed", "accepted"]) {
    await page.evaluate((outcome) => {
      const event = Object.assign(
        new Event("beforeinstallprompt", { cancelable: true }),
        {
          prompt: () => {
            if (outcome === "accepted")
              window.dispatchEvent(new Event("appinstalled"));
          },
          userChoice: Promise.resolve({ outcome }),
        },
      );
      window.dispatchEvent(event);
    }, outcome);
    await expect(guide).toBeHidden();
    await install.click();
    if (outcome === "dismissed") await expect(guide).toBeHidden();
  }
  await expect(dialog.getByRole("button", { name: "已安装" })).toBeDisabled();
  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();
});

test("关于弹窗按内容高度显示且按钮不被拉伸", async ({ page }) => {
  await openApp(page);
  await page.getByRole("button", { name: "关于" }).click();
  const dialog = page.getByRole("dialog", { name: "关于" });
  await expect(dialog).toBeVisible();
  const dialogSize = screenSize(await screenBox(dialog));
  const buttons = await screenBoxes(dialog.getByRole("button"));
  const viewport = await page.evaluate(() => innerHeight);
  expect(dialogSize.height, "弹窗不铺满视口").toBeLessThan(viewport - 100);
  expect(
    Math.max(...buttons.map((button) => screenSize(button).height)),
    "按钮高度",
  ).toBeLessThan(60);
});

test("浏览器中识别到已安装的相关应用时不提供安装按钮", async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, "getInstalledRelatedApps", {
      configurable: true,
      value: () => Promise.resolve([{ platform: "webapp" }]),
    });
  });
  await openApp(page);
  await page.getByRole("button", { name: "关于" }).click();
  const dialog = page.getByRole("dialog", { name: "关于" });
  await expect(dialog.getByRole("button", { name: "已安装" })).toBeDisabled();
  await expect(dialog.getByRole("button", { name: "安装应用" })).toBeHidden();
});
test("界面使用自带字体并完成加载", async ({ page }) => {
  await openApp(page);
  const result = await page.evaluate(
    async ({ family }) => {
      const faces = [...document.fonts].filter(
        (face) => face.family.replaceAll('"', "") === family,
      );
      await document.fonts.load(`16px "${family}"`, "原神杀");
      return {
        family: getComputedStyle(document.body).fontFamily,
        loaded:
          faces.length > 0 && faces.every((face) => face.status === "loaded"),
        check: document.fonts.check(`16px "${family}"`, "原神杀"),
      };
    },
    { family: font.family },
  );
  expect(result.family.replaceAll('"', "")).toContain(font.family);
  expect(result.loaded, "自带字体已加载").toBe(true);
  expect(result.check, "自带字体可用于界面文字").toBe(true);
});
