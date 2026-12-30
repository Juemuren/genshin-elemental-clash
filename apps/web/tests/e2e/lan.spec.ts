import { expect, type Page, test } from "@playwright/test";
import { openApp } from "./app";
import { controller } from "./controls";
import { elementRotation, screenBox, screenSize } from "./geometry";
import {
  expectInVisibleArea,
  expectPanelLayout,
  expectRoomSeats,
  expectTouchTarget,
  renderedTypography,
} from "./panel-layout";

async function toggleHint(page: Page, text: RegExp) {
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
test.use({
  launchOptions: { args: ["--disable-features=WebRtcHideLocalIpsWithMdns"] },
});
test("扫码邀请、文本回信，双方完成联机单挑", async ({
  page: host,
  browser,
}) => {
  const guest = await browser.newPage();
  const hostKey = await controller(host, "keyboard");
  const guestKey = await controller(guest, "gamepad");
  await openApp(host);
  const seed = await host.evaluate(async () => {
    const { draftDuel, duel } = await import(
      "/apps/web/src/application/lan/duel.ts" as string
    );
    let seed = 0;
    while (
      seed < 1000 &&
      (!draftDuel(seed)(0).includes("八重神子") ||
        !draftDuel(seed)(1).includes("琴") ||
        !(await duel("八重神子", "琴", seed))
          .frame(0)
          .game.player.hand.some(
            (card: { suit: string }) => card.suit === "黑桃",
          ))
    )
      seed++;
    return seed;
  });
  for (const page of [host, guest]) {
    await page.addInitScript((seed) => {
      localStorage.setItem("auto-select-target", "false");

      const original = crypto.getRandomValues.bind(crypto);
      crypto.getRandomValues = (array) => {
        if (array instanceof Uint32Array && array.length === 1) array[0] = seed;
        else original(array);
        return array;
      };
    }, seed);
    await openApp(page);
    await page.getByText("局域网联机", { exact: true }).click();
  }
  await host.getByRole("button", { name: "创建房间" }).click();
  const start = host.getByRole("button", { name: "开始游戏" });
  await expect(start).toBeDisabled();
  await expect(start).toHaveAttribute("title", "等待玩家加入");
  await host.getByText("邀请玩家").click();
  await guest.getByText("加入房间").click();
  await expect(host.getByRole("dialog")).toHaveCount(0);
  await host.getByRole("button", { name: "显示二维码" }).click();
  const qr = await host.getByRole("dialog").getByRole("img").screenshot();
  await guest.evaluate(async (data) => {
    const image = new Image();
    image.src = `data:image/png;base64,${data}`;
    await image.decode();
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = image.width;
    const context = canvas.getContext("2d");
    navigator.mediaDevices.getUserMedia = async () => {
      const stream = canvas.captureStream(10);
      context?.drawImage(image, 0, 0);
      return stream;
    };
  }, qr.toString("base64"));
  await guest.getByRole("button", { name: "扫码二维码" }).click();
  await expect(guest.getByRole("dialog", { name: "分享回信码" })).toBeVisible();
  await guest.getByRole("button", { name: "关闭", exact: true }).click();
  await host.getByRole("button", { name: "关闭", exact: true }).click();
  await guest.getByRole("button", { name: "手动交换" }).click();
  await guest.getByRole("button", { name: "手动复制" }).click();
  const answer = await guest
    .getByRole("textbox", { name: "分享回信码" })
    .inputValue();
  await guest.keyboard.press("Escape");
  await guest.getByRole("button", { name: "联机诊断" }).click();
  await expect(guest.getByRole("textbox")).toHaveValue(/ICE=new/);
  await toggleHint(guest, /从本机发起连接/);
  await guest.keyboard.press("Escape");
  await host.getByRole("button", { name: "手动交换" }).click();
  await host.getByRole("button", { name: "手动粘贴" }).click();
  await host.getByRole("textbox", { name: "接收回信码" }).fill(answer);
  await expect(start).toBeEnabled();
  const waiting = guest.getByText("等待房主开始游戏");
  await expect(waiting).toBeVisible();
  await expect(host.getByText("等待房主开始游戏")).toHaveCount(0);
  await expect(guest.getByRole("button", { name: "开始游戏" })).toHaveCount(0);
  await guest.getByRole("button", { name: /1 号位.*房主/ }).click();
  await expect(start).toBeDisabled();
  await expect(waiting).toBeHidden();
  await host.getByRole("button", { name: /同意与/ }).click();
  await expect(
    guest.getByRole("button", { name: /2 号位.*房主/ }),
  ).toBeVisible();
  await guest.getByRole("button", { name: /2 号位.*房主/ }).click();
  await host.getByRole("button", { name: /同意与/ }).click();
  await expect(start.locator("kbd")).toHaveText("Enter");
  await host.keyboard.press("Enter");
  await host.getByRole("button", { name: /八重神子/ }).click();
  await expect(
    host.getByRole("button", { name: "确认选角" }).locator("kbd"),
  ).toHaveText("Enter");
  await host.keyboard.press("Enter");
  await expect(
    host.getByRole("heading", { name: "等待其他玩家选角" }),
  ).toBeVisible();
  await host.keyboard.press("Escape");
  const warning = "退出将取消本局，房主退出还会解散房间。确定退出？";
  await expect(host.getByRole("dialog")).toContainText(warning);
  await host.keyboard.press("Escape");
  await host.getByRole("button", { name: "返回主菜单" }).click();
  await expect(host.getByRole("dialog")).toContainText(warning);
  await host.getByRole("dialog").getByRole("button", { name: /取消/ }).click();
  await expect(
    host.getByRole("heading", { name: "等待其他玩家选角" }),
  ).toBeVisible();
  await guest.getByRole("button", { name: /琴/ }).click();
  await guestKey("Enter", 3);
  for (const [sender, seat, text] of [
    [guest, 1, "hello"],
    [host, 0, "welcome"],
  ] as const) {
    await sender.getByRole("button", { name: "聊天", exact: true }).click();
    await sender.getByPlaceholder("输入消息").fill(text);
    await sender.getByRole("button", { name: "发送", exact: true }).click();
    const receiver = sender === host ? guest : host;
    const bubble = `[data-speaker="${seat}"]`;
    await expect(receiver.locator(bubble)).toHaveText(text);
    await expect(sender.locator(bubble)).toHaveCount(0);
  }
  for (const page of [host, guest]) {
    await expect(page.getByRole("log")).toHaveText("2 号位hello1 号位welcome");
    await page.getByRole("button", { name: "对局", exact: true }).click();
  }
  for (const page of [host, guest, host, guest]) {
    await page.getByRole("button", { name: "摸 0 张" }).click();
    await expect(page.getByRole("button", { name: "结束出牌" })).toBeVisible();
    const key = page === host ? hostKey : guestKey;
    await key("e", 7);
    await key("Escape", 1);
    await expect(page.getByRole("button", { name: "结束出牌" })).toBeVisible();
    await key("e", 7);
    await key("Enter", 3);
  }
  await host.getByRole("button", { name: "摸 0 张" }).click();
  await host.getByRole("button", { name: "雷樱", exact: true }).click();
  await host
    .locator('[data-zone="hand"] button[aria-disabled=false]')
    .first()
    .click();
  const target = host.getByRole("button", { name: /选择.*琴为目标/ });
  if ((await target.getAttribute("aria-pressed")) !== "true")
    await target.click();
  await host.getByRole("button", { name: "发动雷樱", exact: true }).click();
  for (const page of [host, guest]) {
    await expect(
      page
        .locator('[aria-live="polite"]')
        .filter({ hasText: "发动【雷樱】" })
        .first(),
    ).toBeVisible();
    await expect(page.getByRole("log")).toContainText("发动【雷樱】");
    await expect(page.getByRole("log")).toContainText(
      /置于【[^】]*琴】的「樱」/,
    );
  }
  await host.getByRole("button", { name: /议和/ }).click();
  await guest.getByRole("button", { name: "拒绝议和" }).click();
  await host.getByRole("button", { name: "投降", exact: true }).click();
  await host.getByRole("button", { name: "确认投降" }).click();
  await expect(host.getByRole("heading", { name: /失败|战败/ })).toBeVisible();
  await expect(guest.getByRole("heading", { name: /胜利/ })).toBeVisible();
  await host.getByText("返回房间大厅").click();
  await expect(
    guest.getByRole("heading", { name: /单挑模式.*2 \/ 2/ }),
  ).toBeVisible();
  await host.getByRole("button", { name: "弑神模式" }).click();
  await expect(guest.getByRole("heading", { name: /弑神模式/ })).toBeVisible();
  await start.click();
  await host.getByRole("button", { name: /巴尔泽布/ }).click();
  await host.getByRole("button", { name: "确认选角" }).click();
  const human = guest
    .getByRole("region", { name: "选择角色" })
    .getByRole("button");
  for (const remaining of [9, 8, 7]) {
    await expect(human).toHaveCount(remaining);
    await human.first().click();
    await guest.getByRole("button", { name: "确认选角" }).click();
  }
  await guest.getByText("查看所控座位").click();
  await expect(guest.locator("details[open] p")).toHaveCount(3);
  await guest.getByRole("button", { name: "返回主菜单" }).click();
  const leave = guest.getByRole("dialog");
  await expect(leave).toContainText(warning);
  await leave.getByRole("button", { name: /返回主菜单/ }).click();
  await expect(guest.getByRole("button", { name: "新建对局" })).toBeVisible();
  await expect(guest.getByRole("button", { name: "继续对局" })).toHaveCount(0);
  await guest.close();
});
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
