import { expect } from "@playwright/test";
import { openApp } from "./app";
import { controller } from "./controls";
import { test, toggleHint } from "./lan-setup";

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
      "/apps/web/src/features/session/multiplayer/duel.ts" as string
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
    host.getByRole("heading", { name: "等待其它玩家选角" }),
  ).toBeVisible();
  await host.keyboard.press("Escape");
  const warning = "退出将取消本局，房主退出还会解散房间。确定退出？";
  await expect(host.getByRole("dialog")).toContainText(warning);
  await host.keyboard.press("Escape");
  await host.getByRole("button", { name: "返回主菜单" }).click();
  await expect(host.getByRole("dialog")).toContainText(warning);
  await host.getByRole("dialog").getByRole("button", { name: /取消/ }).click();
  await expect(
    host.getByRole("heading", { name: "等待其它玩家选角" }),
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
