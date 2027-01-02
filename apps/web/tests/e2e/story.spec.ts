import { expect, type Locator, test } from "@playwright/test";
import { openApp } from "./app";

test("从默认设置开启键盘控制，按光标播报完成首关", async ({ page }) => {
  await openApp(page);
  const button = (name: string) =>
    page.getByRole("button", { name, exact: true });
  const press = (key: string) => page.keyboard.press(key);
  async function navigate(target: Locator, key = "Tab") {
    await expect(target).toBeVisible();
    for (
      let i = 0;
      i < 20 && !(await target.evaluate((el) => el === document.activeElement));
      i++
    )
      await press(key);
    await expect(target).toBeFocused();
  }
  await navigate(button("设置"));
  await press("Enter");
  await navigate(page.getByRole("tab", { name: "界面" }));
  await press("ArrowRight");
  await expect(page.getByRole("tab", { name: "操作" })).toBeFocused();
  const keyboard = page.getByRole("checkbox", { name: "键盘控制" });
  await expect(keyboard).not.toBeChecked();
  await expect(
    page.getByRole("checkbox", { name: "手柄控制" }),
  ).not.toBeChecked();
  await navigate(keyboard);
  await press("Space");
  await expect(keyboard).toBeChecked();
  await press("Escape");
  for (const [name, key] of [
    ["新建对局", "Tab"],
    ["故事模式", "ArrowRight"],
    ["挑战", "Tab"],
  ] as const) {
    await navigate(button(name), key);
    await press("Space");
  }
  const reading = page.locator("[data-cursor-reading]");
  await expect(reading).toHaveRole("status");
  await expect(reading).toHaveAttribute("aria-live", "polite");
  const announcement = () => reading.ariaSnapshot();
  await expect.poll(announcement).toContain("摸");
  await press("Space");
  await expect.poll(announcement).toContain("第 1 张");
  for (let i = 0; i < 8 && !(await announcement()).includes("元素攻击"); i++) {
    await press("ArrowRight");
    await expect.poll(announcement).toContain(`第 ${i + 2} 张`);
  }
  await expect.poll(announcement).toContain("元素攻击");
  await press("Space");
  await expect.poll(announcement).toContain("木桩");
  await press("Enter");
  await expect(page.getByRole("heading", { name: "胜利" })).toBeVisible();
});

test("完成首关后刷新大厅仍可挑战下一关", async ({ page }) => {
  const button = (name: string) =>
    page.getByRole("button", { name, exact: true });
  async function lobby() {
    await openApp(page);
    await button("新建对局").click();
    await button("故事模式").click();
  }
  async function attack() {
    await button("摸 0 张").click();
    await page
      .getByRole("region", { name: "卡牌区" })
      .getByRole("button", { name: /元素攻击/ })
      .click();
    const use = button("使用");
    if (await use.isDisabled())
      await page.getByRole("button", { name: /选择.*木桩为目标/ }).click();
    await use.click();
  }
  await lobby();
  const next = page
    .getByRole("article")
    .filter({ hasText: "1-2" })
    .getByRole("button");
  await expect(next).toBeDisabled();
  await button("挑战").click();
  await button("目标").click();
  const tasks = page.getByRole("listitem").getByRole("checkbox");
  await expect(tasks).toHaveCount(2);
  await expect(tasks.first()).not.toBeChecked();
  await expect(tasks.last()).not.toBeChecked();
  await attack();
  await expect(page.getByRole("heading", { name: "胜利" })).toBeVisible();
  await expect(tasks.first()).toBeChecked();
  await expect(tasks.last()).toBeChecked();
  await lobby();
  await expect(next).toBeEnabled();
  await next.click();
  await button("目标").click();
  await attack();
  await expect(tasks.last()).toBeChecked();
  await expect(tasks.first()).not.toBeChecked();
  await expect(page.getByText("对敌方触发蒸发反应", { exact: true })).toHaveCSS(
    "text-decoration-line",
    "line-through",
  );
});
