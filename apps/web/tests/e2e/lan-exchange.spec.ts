import { expect } from "@playwright/test";
import { openApp } from "./app";
import { test, toggleHint } from "./lan-setup";

test("切换联机身份，复制邀请码和处理相机拒绝", async ({ page }) => {
  await page.addInitScript(() => {
    let clipboard = "";
    Object.defineProperty(navigator, "clipboard", {
      value: {
        writeText: async (text: string) => {
          clipboard = text;
        },
        readText: async () => clipboard,
      },
    });
    navigator.mediaDevices.getUserMedia = async () => {
      throw new Error("denied");
    };
  });
  await openApp(page);
  const button = (name: string) =>
    page.getByRole("button", { name, exact: true });
  await button("局域网联机").click();
  await expect(button("加入房间")).toBeVisible();
  await expect(button("邀请玩家")).toHaveCount(0);
  await button("创建房间").click();
  await expect(page.getByText("【房主】玩家 1", { exact: true })).toBeVisible();
  await button("邀请玩家").click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await button("复制邀请码").click();
  await expect(button("已复制")).toBeVisible();
  await button("取消邀请").click();
  await button("返回").click();
  await button("加入房间").click();
  await button("扫码二维码").click();
  await expect(page.getByRole("alert")).toContainText("摄像头");
  await page.keyboard.press("Escape");
  await button("粘贴邀请码").click();
  await expect(button("复制回信码")).toBeVisible();
  await expect(page.getByRole("textbox")).toHaveCount(0);
  await button("返回").click();
  await button("创建房间").click();
  await button("邀请玩家").click();
  await expect(button("复制邀请码")).toBeEnabled();
  await expect(page.getByRole("textbox")).toHaveCount(0);
  await button("返回主菜单").click();
  await expect(button("新建对局")).toBeVisible();
});
test("手机横屏无法使用剪贴板时，手动粘贴并纠正无效代码", async ({
  browser,
}) => {
  const page = await browser.newPage({
    hasTouch: true,
    isMobile: true,
    viewport: { width: 844, height: 390 },
  });
  await page.addInitScript(() => {
    Object.defineProperty(navigator, "clipboard", { value: undefined });
    document.execCommand = () => false;
  });
  await openApp(page);
  const button = (name: string) =>
    page.getByRole("button", { name, exact: true });
  await button("局域网联机").click();
  await button("创建房间").click();
  await button("邀请玩家").click();
  await button("复制邀请码").click();
  const field = page.getByRole("textbox");
  const offer = await field.inputValue();
  expect(offer).toContain("candidate:");
  await toggleHint(page, /复制下方代码/);
  await expect(field).toHaveValue(offer);
  await button("关闭").click();
  await button("取消邀请").click();
  await button("返回").click();
  await button("加入房间").click();
  await button("粘贴邀请码").click();
  await expect(field).toBeFocused();
  await toggleHint(page, /粘贴完整代码/);
  await field.fill("invalid");
  const warning = page.getByRole("alert");
  await expect(warning).toBeVisible();
  await expect(warning).toHaveCSS("color", "rgb(243, 139, 168)");
  await button("关闭").click();
  await button("连接设置").click();
  await toggleHint(page, /默认自动寻址/);
  const ip = page.getByLabel(/本机局域网 IPv4/);
  await ip.fill("999.1.1.1");
  await expect(warning).toHaveCSS("color", "rgb(243, 139, 168)");
  await ip.fill("10.127.134.92");
  await expect(warning).toHaveCount(0);
  await button("完成").click();
  await button("粘贴邀请码").click();
  await field.fill(offer);
  await expect(button("复制回信码")).toBeVisible();
  await expect(field).toHaveCount(0);
  await page.getByRole("button", { name: /连接设置/ }).click();
  await expect(button("完成")).toBeInViewport({ ratio: 1 });
  await button("完成").click();
  await button("手动交换").click();
  await button("手动复制").click();
  expect(await field.inputValue()).toMatch(/10\.127\.134\.92 \d+ typ host/);
  await page.close();
});

test("连接失败保留关闭前的状态，手机可手动复制不含凭据的日志", async ({
  page,
}) => {
  await page.setViewportSize({ width: 844, height: 390 });
  await page.addInitScript(() => {
    Object.defineProperty(navigator, "clipboard", { value: undefined });
    document.execCommand = () => false;
    const create = RTCPeerConnection.prototype.createDataChannel;
    RTCPeerConnection.prototype.createDataChannel = function (...args) {
      window.addEventListener("simulateFailure", () => {
        if (this.connectionState === "closed") return;
        Object.defineProperty(this, "connectionState", { value: "failed" });
        this.dispatchEvent(new Event("connectionstatechange"));
      });
      return create.apply(this, args);
    };
  });
  await openApp(page);
  const button = (name: string) =>
    page.getByRole("button", { name, exact: true });
  await button("局域网联机").click();
  await button("创建房间").click();
  await button("邀请玩家").click();
  await expect(button("复制邀请码")).toBeEnabled();
  await page.evaluate(() => window.dispatchEvent(new Event("simulateFailure")));
  await expect(page.getByRole("alert")).toBeVisible();
  await button("联机诊断").click();
  const field = page.getByRole("textbox");
  const log = await field.inputValue();
  expect(log).toContain("peer=failed");
  expect(log).toContain("channel=connecting");
  expect(log).toMatch(/udp .+:\d+ host/i);
  expect(log).not.toMatch(/ice-pwd|ice-ufrag|fingerprint|a=candidate/i);
  await button("复制诊断日志").click();
  await expect(field).toBeFocused();
  expect(
    await field.evaluate(
      (el: HTMLTextAreaElement) => el.selectionEnd - el.selectionStart,
    ),
  ).toBe(log.length);
});
