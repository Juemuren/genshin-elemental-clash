import type { Page } from "@playwright/test";
import { openApp } from "./app";
import { assignGenerals } from "./general-selection";

export async function startEightPlayerMatch(page: Page) {
  await page.setViewportSize({ width: 1280, height: 720 });
  await openApp(page);
  await page.getByRole("button", { name: "新建对局" }).click();
  await page.getByRole("button", { name: "国战模式", exact: true }).click();
  await page.getByRole("combobox", { name: "玩家人数" }).click();
  await page.getByRole("option", { name: "8", exact: true }).click();
  await page.getByRole("button", { name: "填满人机" }).click();
  await page.getByRole("button", { name: "无为人机" }).click();
  await page.getByRole("button", { name: "开始对局", exact: true }).click();
  await assignGenerals(page);
  await page.getByRole("button", { name: "确认选角" }).click();
}
