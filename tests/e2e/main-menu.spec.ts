import { expect, test } from "@playwright/test";

test("主菜单进入大厅，返回后保留模式选择", async ({ page }) => {
  await page.goto("/");
  const start = page.getByRole("button", { name: "新建对局" });
  const duel = page.getByRole("button", { name: "单挑模式", exact: true });
  await expect(duel).toBeHidden();
  await start.click();
  await duel.click();
  await page.getByRole("button", { name: "返回主菜单" }).click();
  await expect(duel).toBeHidden();
  await start.click();
  await expect(duel).toHaveAttribute("aria-pressed", "true");
});

test("关于弹窗处理一次性安装提示和安装完成事件", async ({ page }) => {
  await page.goto("/");
  const about = page.getByRole("button", { name: "关于" });
  await expect(about).toHaveText("关于");
  await about.click();
  const dialog = page.getByRole("dialog", { name: "关于" });
  const guide = dialog.getByText("安装指南");
  const install = dialog.getByRole("button", { name: "安装应用" });
  await expect(guide).toBeHidden();
  await install.click();
  await expect(dialog.getByText(/Safari/)).toBeVisible();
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
    if (outcome === "dismissed")
      await expect(install).toHaveAttribute("aria-expanded", "false");
  }
  await expect(dialog.getByRole("status")).toHaveText("已安装");
  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();
});
