import { resolve } from "node:path";
import { expect, type Page, test } from "@playwright/test";
import { openApp } from "./app";
import { enableControls } from "./controls";
import { screenBoxes } from "./geometry";
import { openTrainingPicker, startTrainingFromLobby } from "./training-setup";

async function enter(page: Page, scene: string, showHints: boolean) {
  const button = (name: string) =>
    page.getByRole("button", { name, exact: true });
  await openApp(page);
  switch (scene) {
    case "主菜单":
      return;
    case "规则":
    case "图鉴": {
      await button(scene).click();
      const dialog = page.getByRole("dialog", { name: scene, exact: true });
      await expect(dialog.locator("article").first()).toBeVisible();
      if (showHints)
        await expect(dialog.locator("[data-command-hints]")).toBeVisible();
      return;
    }
    case "资源下载":
      await button("关于").click();
      break;
    case "操作设置":
      await button("设置").click();
      await page.getByRole("tab", { name: "操作" }).click();
      return;
    case "加入房间":
    case "手动交换":
      await button("局域网联机").click();
      await button("加入房间").click();
      if (scene === "加入房间") return;
      break;
    case "大厅":
    case "选角":
    case "对局":
    case "帮助":
    case "暂停":
    case "牌堆分配":
      await button("新建对局").click();
      if (scene === "大厅") return;
      if (scene === "选角") {
        await openTrainingPicker(page);
        return;
      }
      await startTrainingFromLobby(page);
      if (scene === "对局") {
        await button("摸 0 张").click();
        return;
      }
      if (scene === "牌堆分配") {
        for (const action of ["黎明", "2 AP", "确认"])
          await button(action).click();
        await expect(page.locator("[data-region=distribution]")).toBeVisible();
        return;
      }
      break;
  }
  await button(scene).click();
}

for (const scene of [
  "主菜单",
  "关于",
  "资源下载",
  "设置",
  "操作设置",
  "规则",
  "图鉴",
  "加入房间",
  "手动交换",
  "大厅",
  "选角",
  "对局",
  "帮助",
  "暂停",
  "牌堆分配",
]) {
  test(scene, async ({ page }, info) => {
    const device = info.project.name;
    await enableControls(page, device);
    const showHints = device !== "none";
    await enter(page, scene, showHints);
    const caps = page.locator("kbd[data-device]:visible");
    await page.evaluate(() => document.fonts.ready);
    if (showHints)
      await expect(caps.first()).toHaveAttribute("data-device", device);
    else await expect(caps).toHaveCount(0);
    await page.screenshot({
      path: resolve(info.project.outputDir, device, `${scene}.png`),
      animations: "disabled",
    });
    const viewport = page.viewportSize();
    if (!viewport) throw new Error("截图需要固定视口");
    for (const box of await screenBoxes(caps)) {
      expect(box.left).toBeGreaterThanOrEqual(0);
      expect(box.top).toBeGreaterThanOrEqual(0);
      expect(box.right).toBeLessThanOrEqual(viewport.width);
      expect(box.bottom).toBeLessThanOrEqual(viewport.height);
    }
  });
}
