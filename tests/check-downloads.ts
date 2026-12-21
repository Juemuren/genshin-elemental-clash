import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { chromium } from "@playwright/test";
import { preview } from "vite";

const server = await preview({ preview: { host: "127.0.0.1", port: 0 } });
try {
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage();
    const url = server.resolvedUrls?.local[0];
    assert(url);
    await page.goto(url);
    await page.getByRole("button", { name: "关于" }).click();
    const about = page.getByRole("dialog", { name: "关于" });
    const trigger = about.getByRole("button", { name: "资源下载" });
    await trigger.click();
    const dialog = page.getByRole("dialog", { name: "资源下载" });
    for (const title of ["游戏图鉴", "游戏规则", "实体卡套装"]) {
      const pending = page.waitForEvent("download");
      await dialog.getByRole("link", { name: title }).click();
      const download = await pending;
      const name = `原神杀-${title}.pdf`;
      assert.equal(download.suggestedFilename(), name);
      const data = await readFile(await download.path());
      assert.equal(data.toString("ascii", 0, 5), "%PDF-");
      assert(data.equals(await readFile(`artifacts/print/${name}`)), name);
    }
    await dialog.getByRole("button", { name: "关闭" }).click();
    await trigger.waitFor();
    assert(await trigger.evaluate((button) => button.matches(":focus")));
  } finally {
    await browser.close();
  }
} finally {
  await server.close();
}
