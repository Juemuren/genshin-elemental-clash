import { networkInterfaces } from "node:os";
import { expect, test } from "@playwright/test";
import { openApp } from "./app";

test.describe("默认 WebRTC 设置", () => {
  for (const manual of [false, true])
    test(
      manual
        ? "双方预填本机局域网 IPv4"
        : "房主提供本机局域网 IPv4，客人保持自动寻址",
      async ({ page: host, browser }) => {
        const ip = Object.values(networkInterfaces())
          .flat()
          .find(
            (n) =>
              n &&
              !n.internal &&
              n.family === "IPv4" &&
              /^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(n.address),
          )?.address;
        test.skip(!ip, "需要局域网 IPv4");
        if (!ip) return;
        const guest = await browser.newPage();
        for (const p of [host, guest]) {
          await openApp(p);
          await p.getByRole("button", { name: "局域网联机" }).click();
        }
        await host.getByRole("button", { name: "创建房间" }).click();
        await host.getByText("邀请玩家").click();
        await guest.getByText("加入房间").click();
        const settings = async (page: typeof host) =>
          page.getByRole("button", { name: "连接设置" }).click();
        async function read(page: typeof host) {
          await page.getByRole("button", { name: "手动交换" }).click();
          await page.getByRole("button", { name: "手动复制" }).click();
          const code = await page.getByRole("textbox").inputValue();
          await page.keyboard.press("Escape");
          return code;
        }
        async function paste(page: typeof host, code: string) {
          await page.getByRole("button", { name: "手动交换" }).click();
          await page.getByRole("button", { name: "手动粘贴" }).click();
          await page.getByRole("textbox").fill(code);
        }
        await expect(host.getByRole("textbox")).toHaveCount(0);
        test.skip(
          !(await read(host)).includes(".local"),
          "浏览器已提供真实 IP",
        );
        await settings(host);
        const field = host.getByLabel(/本机局域网 IPv4/);
        await field.fill("999.0.0.1");
        const done = host.getByRole("button", { name: "完成" });
        await expect(done).toBeDisabled();
        await field.fill(ip);
        await done.click();
        const offer = await read(host);
        expect(offer).toContain(ip);
        if (manual) {
          await settings(guest);
          await guest.getByLabel(/本机局域网 IPv4/).fill(ip);
          await guest.getByRole("button", { name: "完成" }).click();
        }
        await paste(guest, offer);
        await expect(
          guest.getByRole("button", { name: "复制回信码" }),
        ).toBeVisible();
        const answer = await read(guest);
        if (manual) {
          expect(answer).toContain(ip);
          expect(answer).not.toContain(".local");
        }
        await paste(
          host,
          manual ? answer : answer.replace(/[\w-]+\.local/g, "missing.local"),
        );
        if (!manual) {
          await guest.getByRole("button", { name: "联机诊断" }).click();
          await guest.getByRole("button", { name: "主动连接" }).click();
        }
        await host.getByRole("button", { name: "开始游戏" }).click();
        await expect(
          host.getByRole("heading", { name: "选择角色" }),
        ).toBeVisible();
        await expect(
          guest.getByRole("heading", { name: "选择角色" }),
        ).toBeVisible();
        await guest.close();
      },
    );
});
