import { expect, type Page, test } from "@playwright/test";
import { openApp } from "./app";
import { assignGenerals } from "./general-selection";

test.use({
  launchOptions: { args: ["--disable-features=WebRtcHideLocalIpsWithMdns"] },
});
test("八个页面连续入房、同步选角、断线暂停和保留座次", async ({
  page: host,
  context,
}) => {
  test.setTimeout(90000);
  const button = (p: Page, name: string) =>
    p.getByRole("button", { name, exact: true });
  const pages = [
    host,
    ...(await Promise.all(Array.from({ length: 7 }, () => context.newPage()))),
  ];
  function player(index: number) {
    const page = pages[index];
    if (!page) throw new Error(`找不到玩家页面：${index}`);
    return page;
  }
  await context.addInitScript(() => {
    let code = "";
    Object.defineProperty(navigator, "clipboard", {
      value: {
        readText: async () => code,
        writeText: async (text: string) => {
          code = text;
        },
      },
    });
    const send = RTCDataChannel.prototype.send;
    RTCDataChannel.prototype.send = function (data) {
      if (typeof data === "string" && JSON.parse(data).state?.frames.length) {
        document.documentElement.dataset.bytes = String(
          new TextEncoder().encode(data).length,
        );
      }
      return Reflect.apply(send, this, [data]);
    };
  });
  await Promise.all(
    pages.map(async (p) => {
      await openApp(p);
      await button(p, "局域网联机").click();
      await button(p, p === host ? "创建房间" : "加入房间").click();
    }),
  );
  const start = Date.now();
  await button(host, "身份模式").click();
  await host.getByRole("combobox", { name: "玩家人数" }).click();
  await host.getByRole("option", { name: "8" }).click();
  await button(host, "邀请玩家").click();
  async function transfer(from: Page, to: Page, label: string) {
    await button(from, `复制${label}`).click();
    const code = await from.evaluate(() => navigator.clipboard.readText());
    await to.evaluate((code) => navigator.clipboard.writeText(code), code);
    await button(to, `粘贴${label}`).click();
  }
  for (const [i, p] of pages.slice(1).entries()) {
    await transfer(host, p, "邀请码");
    await transfer(p, host, "回信码");
    await expect(
      p.getByRole("heading", { name: new RegExp(`${i + 2} / 8`) }),
    ).toBeVisible();
    if (i === 0) {
      await button(host, "取消邀请").click();
      await expect(host.getByRole("heading", { name: /2 \/ 8/ })).toBeVisible();
      await button(host, "邀请玩家").click();
    }
  }
  await expect(button(host, "开始游戏")).toBeEnabled();
  const elapsed = Date.now() - start;
  await button(host, "开始游戏").click();
  const pick = (p: Page) => p.getByRole("heading", { name: "选择角色" });
  await Promise.all(
    pages.map((p) =>
      expect(
        p.getByRole("heading", { name: /选择角色|等待其他玩家选角/ }),
      ).toBeVisible(),
    ),
  );
  const flags = await Promise.all(pages.map((p) => pick(p).isVisible()));
  expect(flags.filter(Boolean)).toHaveLength(1);
  const choose = async (p: Page) => {
    await expect(pick(p)).toBeVisible();
    await p
      .getByRole("region", { name: "选择角色" })
      .getByRole("button")
      .first()
      .click();
    await button(p, "确认选角").click();
  };
  await choose(player(flags.indexOf(true)));
  await Promise.all(pages.filter((_, i) => !flags[i]).map(choose));
  await Promise.all(pages.map((p) => expect(p.getByRole("log")).toBeVisible()));
  const viewer = player(flags.indexOf(true));
  const others = pages.filter((p) => p !== viewer);
  await Promise.all(
    others.map(async (p, i) => {
      await button(p, "聊天").click();
      await p.getByPlaceholder("输入消息").fill(`消息 ${i + 1}`);
    }),
  );
  await viewer.bringToFront();
  await Promise.all(others.map((p) => button(p, "发送").click()));
  await expect(viewer.locator("[data-speaker]")).toHaveCount(7);
  const upper = viewer.locator("[data-seat]:not([data-side]) [data-speaker]");
  await expect(upper).toHaveCount(3);
  for (const bubble of await upper.all()) {
    const offset = await bubble.evaluate((node) => {
      const tip = getComputedStyle(node, "::before");
      return Number.parseFloat(tip.left) - Number.parseFloat(tip.right);
    });
    expect(Math.abs(offset)).toBeLessThan(1);
  }
  const bytes = await host.evaluate(
    () => document.documentElement.dataset.bytes,
  );
  test.info().annotations.push({
    type: "LAN",
    description: JSON.stringify({ elapsed, bytes }),
  });
  await player(7).close();
  await expect(
    host.getByRole("status").filter({ hasText: "玩家离线" }),
  ).toBeVisible({ timeout: 30000 });
  await button(host, "结束本局并返回大厅").click();
  await expect(
    player(1).getByRole("heading", { name: /7 \/ 8/ }),
  ).toBeVisible();
  await host.getByRole("combobox").click();
  await host.getByRole("option", { name: "7" }).click();
  await button(host, "开始游戏").click();
  await expect(
    player(1).getByRole("heading", { name: /选择角色|等待其他玩家选角/ }),
  ).toBeVisible();
  await player(6).close();
  await expect(host.getByRole("heading", { name: /6 \/ 7/ })).toBeVisible({
    timeout: 30000,
  });
  await button(host, "国战模式").click();
  await host.getByRole("radio", { name: "随机座位" }).check();
  await expect(player(1).getByText("随机座位", { exact: true })).toBeVisible();
  await expect(
    player(1).getByRole("region", { name: "房间座位" }),
  ).not.toContainText(/\d+ 号位/);
  await expect(player(1).getByRole("radio", { name: "随机座位" })).toHaveCount(
    0,
  );
  await button(host, "开始游戏").click();
  const remaining = pages.slice(0, 6);
  await Promise.all(
    remaining.map(async (p) => {
      await expect(pick(p)).toBeVisible();
      await assignGenerals(p);
      await button(p, "确认选角").click();
    }),
  );
  await Promise.all(
    remaining.map((p) => expect(p.getByRole("log")).toBeVisible()),
  );
  // 发起始手牌时，任意玩家都可能先收到「烟花」等可选技能的询问。
  const revealers = async () => {
    const visible = await Promise.all(
      remaining.map(async (p) => {
        const skip = button(p, "跳过");
        if (await skip.isVisible()) await skip.click();
        return button(p, "亮出双将").isVisible();
      }),
    );
    return remaining.filter((_, index) => visible[index]);
  };
  await expect.poll(revealers, { timeout: 15000 }).toHaveLength(1);
  const [first] = await revealers();
  if (!first) throw new Error("没有可亮将玩家");
  await button(first, "亮出双将").click();
  await expect(first.getByRole("button", { name: /^手牌 7/ })).toBeVisible();
  await Promise.all(
    remaining.map((p) => expect(p.getByRole("log")).toContainText("亮出")),
  );
});
