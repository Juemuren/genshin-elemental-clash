import { expect, test } from "@playwright/test";
import { font } from "../../../../assets/fonts";
import { openApp } from "./app";
import {
  expectWithin,
  screenBox,
  screenBoxes,
  screenSize,
  tolerance,
} from "./geometry";
import {
  expectInVisibleArea,
  expectPanelLayout,
  expectRoomSeats,
  expectTouchTarget,
  fullscreenViewports,
  renderedTypography,
} from "./panel-layout";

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

test("关于和资源下载的相邻链接之间有分隔线", async ({ page }) => {
  await openApp(page);
  for (const name of ["关于", "资源下载"]) {
    await page.getByRole("button", { name, exact: true }).click();
    const links = page
      .getByRole("dialog", { name, exact: true })
      .getByRole("link");
    await expect(links).toHaveCount(3);
    for (const link of (await links.all()).slice(1)) {
      await expect(link).toHaveCSS("border-top-style", "solid");
      await expect(link).toHaveCSS("border-top-width", "1px");
    }
  }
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
      const faces = await document.fonts.load(`16px "${family}"`, "原神杀");
      return {
        family: getComputedStyle(document.body).fontFamily,
        fonts: performance
          .getEntriesByType("resource")
          .map(({ name }) => name)
          .filter((name) => name.endsWith(".woff2")),
        loaded:
          faces.length > 0 && faces.every((face) => face.status === "loaded"),
        check: document.fonts.check(`16px "${family}"`, "原神杀"),
      };
    },
    { family: font.family },
  );
  expect(result.family.replaceAll('"', "")).toContain(font.family);
  expect(result.fonts).toEqual([expect.stringContaining("NotoSansSC-Menu")]);
  expect(result.loaded, "自带字体已加载").toBe(true);
  expect(result.check, "自带字体可用于界面文字").toBe(true);
});

test.describe("小屏菜单与大厅", () => {
  test.use({ hasTouch: true, viewport: { width: 568, height: 320 } });
  test("关于面板可滑到末项并直接关闭", async ({ page }) => {
    await openApp(page);
    for (const size of [
      { width: 568, height: 320 },
      { width: 320, height: 568 },
      { width: 798, height: 384 },
      { width: 915, height: 412 },
    ]) {
      await page.setViewportSize(size);
      await expect(page.locator("main")).toHaveAttribute(
        "data-rotated",
        String(size.width < size.height),
      );
      await page.getByRole("button", { name: "关于", exact: true }).tap();
      const dialog = page.getByRole("dialog", { name: "关于" });
      const close = dialog.getByRole("button", { name: "关闭" });
      const last = dialog.getByRole("link").last();
      await expectTouchTarget(close);
      await expectTouchTarget(last);
      const body = dialog.locator("header + div");
      const header = dialog.locator("header");
      const initial = await screenBox(header);
      expect(
        await body.evaluate((el) => {
          el.scrollTop = (el.scrollHeight - el.clientHeight) / 2;
          return el.scrollTop;
        }),
      ).toBeGreaterThan(0);
      const clip = await screenBox(body);
      expect(await screenBox(header)).toEqual(initial);
      if (size.width < size.height)
        expect(clip.right).toBeLessThanOrEqual(initial.left);
      else expect(clip.top).toBeGreaterThanOrEqual(initial.bottom);
      await expectPanelLayout(page, {
        kind: "reading",
        body,
        action: close,
        text: last,
        minLines: 4,
        minFontSize: 14,
        last,
      });
      await expectInVisibleArea(last, "关于面板末项");
      await close.tap();
      await expect(dialog).toBeHidden();
    }
  });
  test("入口文字放大且模式与四个座位各占一行", async ({ page }) => {
    await openApp(page);
    const button = (name: string) =>
      page.getByRole("button", { name, exact: true });
    const start = button("新建对局");
    const about = button("关于");
    expectWithin(
      screenSize(await screenBox(about.locator("svg"))).width,
      (await renderedTypography(about)).fontSize,
      tolerance.contract,
    );
    expectWithin(
      screenSize(await screenBox(start.locator("svg"))).width,
      (await renderedTypography(start)).fontSize * (24 / 21),
      tolerance.contract,
    );
    await expectInVisibleArea(button("对局记录"), "主菜单末项");
    expect((await renderedTypography(start)).fontSize).toBeGreaterThanOrEqual(
      11,
    );
    await start.tap();
    await button("国战模式").tap();
    const first = button("训练模式");
    expect((await renderedTypography(first)).fontSize).toBeGreaterThanOrEqual(
      8.5,
    );
    expect((await screenBox(first)).top).toBeCloseTo(
      (await screenBox(button("国战模式"))).top,
      0,
    );
    const seats = page.getByRole("article");
    await expect(seats).toHaveCount(4);
    const row = await screenBox(seats.first());
    for (const box of await screenBoxes(seats))
      expect(box.top).toBeCloseTo(row.top, 0);
    await expectInVisibleArea(button("开始对局"), "开始对局");
  });
});

for (const viewport of fullscreenViewports) {
  test.describe(`全屏大厅 ${viewport.width} × ${viewport.height}`, () => {
    test.use({ viewport, hasTouch: true, isMobile: true });
    test("八人满员时两排座位和开始按钮同时可见", async ({ page }) => {
      await openApp(page);
      const button = (name: string) =>
        page.getByRole("button", { name, exact: true });
      await expectTouchTarget(button("新建对局"), 36);
      await button("新建对局").tap();
      await button("国战模式").tap();
      await page.getByRole("combobox", { name: "玩家人数" }).tap();
      await page.getByRole("option", { name: "8", exact: true }).tap();
      await button("填满人机").tap();
      await button("无为人机").tap();
      const seats = page.getByRole("article");
      await expectRoomSeats(seats);
      for (const control of [
        button("国战模式"),
        button("移除人机").last(),
        button("开始对局"),
      ]) {
        await expectInVisibleArea(control, "大厅操作完整可见");
        await expectTouchTarget(control, 30);
        expect(
          (await renderedTypography(control)).fontSize,
        ).toBeGreaterThanOrEqual(12.9);
      }
    });
  });
}
