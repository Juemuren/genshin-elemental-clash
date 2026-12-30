import { test as base, expect, type Page } from "@playwright/test";

export async function toggleHint(page: Page, text: RegExp) {
  const dialog = page.getByRole("dialog");
  const help = dialog.getByRole("button", { name: /操作提示$/ });
  const hint = dialog.getByText(text);
  await expect(hint).toBeHidden();
  await help.click();
  await expect(help).toHaveAttribute("aria-expanded", "true");
  await expect(hint).toBeVisible();
  await help.click();
  await expect(hint).toBeHidden();
}

// 无头 Chromium 环境无法解析另一连接的 mDNS 地址。
export const test = base.extend({
  launchOptions: { args: ["--disable-features=WebRtcHideLocalIpsWithMdns"] },
});
