import { expect, test } from "@playwright/test";
import { openApp } from "./app";
import { controller } from "./controls";
import { screenBoxes } from "./geometry";

import { setSeed } from "./training-setup";

test("单设备从主菜单到结算并返回大厅，两种输入产生相同指令", async ({
  browser,
}) => {
  test.setTimeout(90000);
  const records = [];
  for (const device of ["keyboard", "gamepad"] as const) {
    const page = await browser.newPage({
      viewport: { width: 960, height: 720 },
    });
    try {
      await setSeed(page, 422);
      const key = await controller(page, device);
      await openApp(page);
      const pick = () => key("Space", 0);
      const accept = () => key("Enter", 3);
      const down = () => key("ArrowDown", 13);
      const tab = () => key("Tab", 5);
      await tab();
      await expect(
        page.getByRole("button", { name: "新建对局" }),
      ).toBeFocused();
      await pick();
      const seat = page.getByRole("article", { name: "1 号位" });
      const player = seat.getByRole("button", { name: "选择角色" });
      await expect(player).toBeVisible();
      for (
        let n = 0;
        n < 6 &&
        !(await seat.evaluate((el) => el.contains(document.activeElement)));
        n++
      )
        await tab();
      await expect(
        seat.getByRole("button", { name: "切换控制者" }),
      ).toBeFocused();
      await down();
      await expect(player).toBeFocused();
      await expect(player.locator("kbd")).toHaveText(
        device === "keyboard" ? "Space" : "A",
      );
      await pick();
      const grid = page.locator("[data-picker-grid]");
      await expect(grid).toBeVisible();
      const index = await grid
        .locator("button")
        .evaluateAll((nodes) =>
          nodes.findIndex((el) => el.textContent?.includes("莫娜")),
        );
      expect(index).toBeGreaterThanOrEqual(0);
      for (let i = 0; i < index; i++) await key("ArrowRight", 15);
      const reading = page.locator("[data-cursor-reading]");
      await expect(reading).toContainText("莫娜", { timeout: 2000 });
      await pick();
      await expect(reading).toContainText("已选中");
      const confirmKey = device === "keyboard" ? "Enter" : "Y";
      await expect(
        grid.locator("..").locator("[data-directions='left right up down']"),
      ).toHaveAttribute("data-device", device);
      await expect(
        page.getByRole("dialog").filter({ has: grid }),
      ).toContainText("切换区域");
      await expect(
        grid.locator("..").locator("[data-command-hints]"),
      ).toContainText("选择");
      await expect(
        page.getByRole("button", { name: "确认选角" }).locator("kbd"),
      ).toHaveText(confirmKey);
      await accept();
      await expect(player).toBeFocused();
      await expect(
        page.getByRole("button", { name: "开始训练" }).locator("kbd"),
      ).toHaveText(confirmKey);
      await accept();
      await expect(
        page.getByRole("heading", { name: "观星", exact: true }),
      ).toBeVisible();
      await pick();
      await expect(
        page.getByRole("heading", { name: "发动观星" }),
      ).toBeVisible();
      await accept();
      const distribution = page.getByRole("region", { name: "展示牌" });
      await expect(distribution).toBeVisible();
      await expect(reading).toContainText(/待分配.*第 1 张.*甜甜花酿鸡.*拿起/);
      await expect(
        page
          .locator("[data-region=distribution] [data-command-hints]")
          .filter({ hasText: "拿起" }),
      ).toBeVisible();
      await pick();
      await expect(reading).toContainText("放下");
      await down();
      await pick();
      await key("ArrowUp", 12);
      await pick();
      await down();
      await pick();
      await accept();
      await expect(page.getByRole("button", { name: "摸 0 张" })).toBeVisible();
      await pick();
      await expect(
        page.getByRole("button", { name: "结束出牌" }),
      ).toBeVisible();
      const hand = page.locator("[data-zone=hand] [data-nav-id]");
      const order = () =>
        hand.evaluateAll((nodes) =>
          nodes.map((node) => node.getAttribute("data-nav-id")),
        );
      const original = await order();
      await expect(reading).toContainText(/第 1 张.*攻击/);
      await expect(
        page.locator(
          "main > header [data-command-hints], [data-guide=hand] [data-command-hints], [data-guide=log] [data-command-hints]",
        ),
      ).toHaveCount(0);
      const hints = page.locator(
        "[data-guide=controls] > [data-command-hints]",
      );
      await expect(hints).toContainText("拿起");
      const caps = await screenBoxes(hints.locator("kbd"));
      expect(new Set(caps.map((box) => box.top)).size).toBe(1);
      expect(original.length).toBeGreaterThan(1);
      await key("r", 8);
      await key("ArrowRight", 15);
      await key("Escape", 1);
      expect(await order()).toEqual(original);
      await expect(hand.first().locator("..")).toHaveAttribute(
        "data-cursor",
        "true",
      );
      await key("r", 8);
      await key("ArrowRight", 15);
      await pick();
      expect(await order()).toEqual([
        original[1],
        original[0],
        ...original.slice(2),
      ]);
      await key("r", 8);
      await key("ArrowLeft", 14);
      await accept();
      expect(await order()).toEqual(original);
      await key("q", 2);
      await expect(page.getByRole("tooltip")).toBeVisible();
      await key("Escape", 1);
      await expect(page.getByRole("tooltip")).toBeHidden();
      await pick();
      await expect(
        page.getByRole("button", { name: "选择木桩为目标" }),
      ).toBeVisible();
      await expect(hints).toContainText("选择");
      await expect(
        page.locator('[data-guide=controls] [data-hint-keys="accept"] kbd'),
      ).toHaveText(confirmKey);
      await expect(reading).toContainText(/木桩.*HP.*确认目标/);
      await expect(page.locator("main > [data-command-hints]")).toHaveCount(0);
      await tab();
      await expect(hints.filter({ hasText: "详情" })).toBeVisible();
      await tab();
      await expect(hints).toContainText("滚动");
      await key("Shift+Tab", 4);
      await key("Shift+Tab", 4);
      await expect(hints).toContainText("选择");
      await expect(
        page.locator('[data-guide=controls] [data-hint-keys="accept"] kbd'),
      ).toHaveText(confirmKey);
      await pick();
      await expect(
        page.getByRole("button", { name: "选择木桩为目标" }),
      ).toBeVisible();
      await accept();
      await expect(
        page.getByRole("img", { name: /^木桩 HP/ }),
      ).not.toHaveAccessibleName("木桩 HP 100 / 100");
      await expect(
        page.getByRole("button", { name: "结束出牌" }).locator("kbd"),
      ).toHaveText(device === "keyboard" ? "E" : "RT");
      await key("e", 7);
      await pick();
      await expect(page.getByText("确认结束出牌阶段？")).toBeVisible();
      await accept();
      await expect(
        page.getByRole("heading", { name: "观星", exact: true }),
      ).toBeVisible();
      await down();
      await pick();
      await expect(page.getByRole("button", { name: "摸 0 张" })).toBeVisible();
      await pick();
      await expect(
        page.getByRole("button", { name: "结束出牌" }),
      ).toBeVisible();
      await expect(
        page.getByRole("button", { name: "结束出牌" }).locator("kbd"),
      ).toHaveText(device === "keyboard" ? "E" : "RT");
      await key("e", 7);
      await pick();
      await expect(page.getByText("确认结束出牌阶段？")).toBeVisible();
      await accept();
      await expect(
        page.getByRole("button", { name: "投降", exact: true }),
      ).toBeVisible();
      const surrender = page
        .locator("[data-cursor=true]")
        .filter({ hasText: "投降" });
      for (let i = 0; i < 15 && !(await surrender.count()); i++) await tab();
      await expect(surrender).toBeVisible();
      await pick();
      await expect(
        page.getByRole("button", { name: "确认投降" }),
      ).toBeVisible();
      await accept();
      await expect(page.getByText("失败", { exact: true })).toBeVisible();
      await key("Escape", 1);
      await expect(
        page.getByRole("button", { name: "开始训练" }),
      ).toBeVisible();
      const commands = await page.evaluate(() => {
        const key = Object.keys(localStorage).find((key) =>
          key.startsWith("clash:records:"),
        );
        if (!key) throw new Error("没有已完成的对局");
        return JSON.parse(localStorage.getItem(key) ?? "").snapshot.record
          .commands;
      });
      expect(
        commands.filter(
          (command: { action?: { kind: string } }) =>
            command.action?.kind === "play",
        ),
      ).toHaveLength(1);
      expect(
        commands.filter(
          (command: { action?: { kind: string } }) =>
            command.action?.kind === "surrender",
        ),
      ).toHaveLength(1);
      expect(
        commands.filter(
          (command: { seat: number; action?: { kind: string } }) =>
            command.seat === 0 && command.action?.kind === "end",
        ),
      ).toHaveLength(2);
      records.push(commands);
      await key("Escape", 1);
      await expect(
        page.getByRole("button", { name: "新建对局" }),
      ).toBeVisible();
      await tab();
      await key("ArrowLeft", 14);
      await expect(
        page.getByRole("button", { name: "对局记录" }),
      ).toBeFocused();
      await pick();
      const watch = page.getByRole("button", { name: /回放/ }).last();
      await expect(watch).toBeVisible();
      for (
        let n = 0;
        n < 5 && !(await watch.evaluate((el) => el === document.activeElement));
        n++
      )
        await tab();
      await expect(watch).toBeFocused();
      await pick();
      const slider = page.getByRole("slider");
      await expect(slider).toHaveValue("0");
      await expect(
        page
          .getByRole("button", { name: "下一步", exact: true })
          .locator("kbd"),
      ).toHaveText("→");
      await expect(page.locator("main > [data-command-hints]")).toHaveCount(0);
      await key("ArrowRight", 15);
      await expect(slider).toHaveValue("1");
      await key("ArrowLeft", 14);
      await expect(slider).toHaveValue("0");
      await key("Escape", 1);
      await expect(slider).toHaveCount(0);
    } finally {
      await page.close();
    }
  }
  expect(records[0]).toEqual(records[1]);
});
