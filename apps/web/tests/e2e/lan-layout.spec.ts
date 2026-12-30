import { expect, type Page } from "@playwright/test";
import { openApp } from "./app";
import { elementRotation, screenBox, screenSize } from "./geometry";
import { test } from "./lan-setup";
import {
  expectInVisibleArea,
  expectPanelLayout,
  expectRoomSeats,
  expectTouchTarget,
  renderedTypography,
} from "./panel-layout";

test("小屏联机选角可阅读技能并保持触控尺寸", async ({ browser }) => {
  test.setTimeout(60000);
  const size = { width: 568, height: 320 };
  const options = { hasTouch: true, isMobile: true, viewport: size };
  const host = await browser.newPage(options);
  const guest = await browser.newPage(options);
  for (const page of [host, guest]) {
    await page.addInitScript(() => {
      let code = "";
      Object.defineProperty(navigator, "clipboard", {
        value: {
          readText: async () => code,
          writeText: async (text: string) => {
            code = text;
          },
        },
      });
    });
  }
  const button = (page: Page, name: string) =>
    page.getByRole("button", { name, exact: true });
  await openApp(host);
  await openApp(guest);
  await button(host, "局域网联机").tap();
  await button(host, "创建房间").tap();
  await button(guest, "局域网联机").tap();
  await button(guest, "加入房间").tap();
  await button(host, "邀请玩家").tap();
  await button(host, "复制邀请码").tap();
  const offer = await host.evaluate(() => navigator.clipboard.readText());
  await guest.evaluate((text) => navigator.clipboard.writeText(text), offer);
  await button(guest, "粘贴邀请码").tap();
  await button(guest, "复制回信码").tap();
  const answer = await guest.evaluate(() => navigator.clipboard.readText());
  await host.evaluate((text) => navigator.clipboard.writeText(text), answer);
  await button(host, "粘贴回信码").tap();
  await button(host, "开始游戏").tap();
  const heading = (page: Page) =>
    page.getByRole("heading", { name: /选择角色|等待其他玩家选角/ });
  await expect(heading(host)).toBeVisible();
  await expect(heading(guest)).toBeVisible();
  const picking = async () => {
    for (const page of [host, guest]) {
      if (await page.getByRole("region", { name: "选择角色" }).isVisible())
        return page;
    }
    throw new Error("没有处于选角的页面");
  };
  const first = await picking();
  const second = first === host ? guest : host;
  const aside = first.locator("aside");
  const confirm = first.getByRole("button", { name: "确认选角" });
  const cards = first
    .getByRole("region", { name: "选择角色" })
    .getByRole("button");
  const backToList = first.getByRole("button", { name: "返回角色列表" });
  for (const viewport of [
    { width: 568, height: 320 },
    { width: 320, height: 568 },
  ]) {
    await Promise.all(
      [host, guest].map((page) => page.setViewportSize(viewport)),
    );
    if (await backToList.isVisible()) await backToList.tap();
    for (const card of await cards.all()) await expectTouchTarget(card);
    await cards.first().tap();
    await expectPanelLayout(first, {
      kind: "reading",
      body: aside.locator("dl").locator(".."),
      action: confirm,
      text: aside.locator("dd").first(),
      minFontSize: 14,
      minLines: 4,
      last: aside.locator("dd").last(),
    });
    await expectTouchTarget(confirm);
    for (const label of await first.locator("header p, ol span").all()) {
      const { fontSize } = await renderedTypography(label);
      expect(fontSize, "联机选角信息字号").toBeGreaterThanOrEqual(13);
    }
  }
  await confirm.tap();
  await expect(heading(second)).toBeVisible();
  await second
    .getByRole("region", { name: "选择角色" })
    .getByRole("button")
    .first()
    .tap();
  await second.getByRole("button", { name: "确认选角" }).tap();
  await expect(host.getByRole("log")).toBeVisible();
  await expect(guest.getByRole("log")).toBeVisible();
  await host.close();
  await guest.close();
});

test("手机长信令只需扫一张静态二维码，横屏与模拟横屏的摄像头铺满视口", async ({
  browser,
}) => {
  const page = await browser.newPage({
    hasTouch: true,
    isMobile: true,
    viewport: { width: 844, height: 390 },
  });
  await page.addInitScript(() => {
    const proto = RTCPeerConnection.prototype;
    const get = Object.getOwnPropertyDescriptor(proto, "localDescription")?.get;
    Object.defineProperty(proto, "localDescription", {
      get() {
        const desc = get?.call(this);
        if (!desc) return desc;
        return {
          type: desc.type,
          sdp: desc.sdp + "a=x-test:padding\r\n".repeat(120),
        };
      },
    });
    navigator.mediaDevices.getUserMedia = async () => {
      const canvas = document.createElement("canvas");
      canvas.width = 640;
      canvas.height = 360;
      const stream = canvas.captureStream(10);
      canvas.getContext("2d")?.fillRect(0, 0, 640, 360);
      return stream;
    };
  });
  await openApp(page);
  const button = (name: string) =>
    page.getByRole("button", { name, exact: true });
  await button("局域网联机").tap();
  await button("创建房间").tap();
  await button("邀请玩家").tap();
  await button("显示二维码").tap();
  const qr = page.getByRole("dialog").getByRole("img");
  await expect(qr).toBeInViewport({ ratio: 0.99 });
  const imageData = await qr.screenshot();
  const guest = await browser.newPage();
  await openApp(guest);
  await guest.evaluate(async (data) => {
    const image = new Image();
    image.src = `data:image/png;base64,${data}`;
    await image.decode();
    navigator.mediaDevices.getUserMedia = async () => {
      const canvas = document.createElement("canvas");
      canvas.width = canvas.height = image.width;
      const stream = canvas.captureStream(10);
      canvas.getContext("2d")?.drawImage(image, 0, 0);
      return stream;
    };
  }, imageData.toString("base64"));
  await guest.getByRole("button", { name: "局域网联机" }).click();
  await guest.getByRole("button", { name: "加入房间" }).click();
  await guest.getByRole("button", { name: "扫码二维码" }).click();
  await expect(guest.getByRole("dialog", { name: "分享回信码" })).toBeVisible({
    timeout: 10000,
  });
  await guest.close();
  await expect(page.getByRole("dialog").getByRole("button")).toHaveCount(1);
  await button("关闭").tap();
  await button("扫码二维码").tap();
  const video = page.locator("video");
  for (const size of [
    { width: 844, height: 390 },
    { width: 390, height: 844 },
  ]) {
    await page.setViewportSize(size);
    await expect
      .poll(async () =>
        (async () => {
          const size = screenSize(await screenBox(video));
          return [
            Math.round(size.width),
            Math.round(size.height),
            await elementRotation(video),
          ];
        })(),
      )
      .toEqual([size.width, size.height, 0]);
    await expect(button("关闭")).toBeInViewport({ ratio: 0.99 });
  }
  await button("关闭").tap();
  await page.close();
});

test.describe("联机房间小屏布局", () => {
  test.use({
    hasTouch: true,
    isMobile: true,
    viewport: { width: 568, height: 320 },
  });
  test("八个座位、房主操作和连接设置在旋转后可用", async ({ page }) => {
    const button = (name: string) =>
      page.getByRole("button", { name, exact: true });
    await openApp(page);
    await button("局域网联机").tap();
    await button("创建房间").tap();
    await button("国战模式").tap();
    await page.getByRole("combobox", { name: "玩家人数" }).tap();
    await page.getByRole("option", { name: "8", exact: true }).tap();
    const seats = page.getByRole("article");
    await expect(seats).toHaveCount(8);
    for (const size of [
      { width: 568, height: 320 },
      { width: 320, height: 568 },
      { width: 798, height: 384 },
      { width: 667, height: 375 },
      { width: 844, height: 390 },
    ]) {
      await page.setViewportSize(size);
      await expect(page.locator("main")).toHaveAttribute(
        "data-rotated",
        String(size.width < size.height),
      );
      // 横屏之间切换时方向不变，等待舞台也已适配新的视口高度。
      await expect
        .poll(async () => {
          const box = screenSize(await screenBox(page.locator("main")));
          return Math.round(Math.min(box.width, box.height));
        })
        .toBe(Math.min(size.width, size.height));
      await expectRoomSeats(seats);
      for (const name of ["邀请玩家", "开始游戏", "返回主菜单"]) {
        await expectInVisibleArea(button(name), name);
        await expectTouchTarget(button(name), 24);
      }
    }
    // 联机身份来自固定文案，用长标签检查翻译或昵称加长时的换行。
    const label = seats.first().locator("strong");
    await label.evaluate((el) => {
      el.textContent = "PlayerWithALongUnbrokenName12345678";
    });
    expect(
      await label.evaluate((el) => el.scrollWidth <= el.clientWidth + 1),
    ).toBe(true);
    await button("返回").tap();
    await button("加入房间").tap();
    for (const size of [
      { width: 568, height: 320 },
      { width: 320, height: 568 },
    ]) {
      await page.setViewportSize(size);
      await button("连接设置").tap();
      const done = button("完成");
      await expectInVisibleArea(page.getByLabel(/本机局域网 IPv4/), "地址输入");
      await expectInVisibleArea(done, "连接设置确认");
      await expectTouchTarget(done);
      await done.tap();
    }
  });
});
