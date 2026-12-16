import { expect, test } from "@playwright/test";

// 无头 Chromium 环境无法解析另一连接的 mDNS 地址。
test.use({
  launchOptions: { args: ["--disable-features=WebRtcHideLocalIpsWithMdns"] },
});
test("扫码邀请、文本回信，双方完成联机单挑", async ({
  page: host,
  browser,
}) => {
  const guest = await browser.newPage();
  await host.goto("/");
  const seed = await host.evaluate(async () => {
    const { draftDuel } = await import(
      "/src/application/lan/duel.ts" as string
    );
    let seed = 0;
    while (
      seed < 1000 &&
      (!draftDuel(seed)().includes("迪卢克") ||
        !draftDuel(seed)("迪卢克").includes("琴"))
    )
      seed++;
    return seed;
  });
  for (const page of [host, guest]) {
    await page.addInitScript((seed) => {
      const original = crypto.getRandomValues.bind(crypto);
      crypto.getRandomValues = (array) => {
        if (array instanceof Uint32Array && array.length === 1) array[0] = seed;
        else original(array);
        return array;
      };
    }, seed);
    await page.goto("/");
    await page.getByText("局域网联机", { exact: true }).click();
  }
  await host.getByText("创建房间").click();
  await guest.getByText("加入房间").click();
  const qr = await host
    .locator("section:not([hidden]) svg:has(title)")
    .screenshot();
  await guest
    .locator("input[type=file]")
    .setInputFiles({ name: "code.png", mimeType: "image/png", buffer: qr });
  await expect(guest.getByLabel("粘贴房主的邀请")).toHaveValue(
    await host.getByLabel("本机信令").inputValue(),
  );
  await guest.getByText("生成回信").click();
  await host
    .getByLabel("粘贴对方的回信")
    .fill(await guest.getByLabel("本机信令").inputValue());
  await host.getByRole("button", { name: "连接", exact: true }).click();
  await host.getByRole("button", { name: "迪卢克", exact: true }).click();
  await guest.getByRole("button", { name: "琴", exact: true }).click();
  for (const page of [host, guest, host, guest]) {
    await page.getByRole("button", { name: "跳过摸牌" }).click();
    await page.getByRole("button", { name: "结束出牌" }).click();
  }
  await host.getByRole("button", { name: /议和/ }).click();
  await guest.getByRole("button", { name: "拒绝议和" }).click();
  await host.getByRole("button", { name: "投降", exact: true }).click();
  await host.getByRole("button", { name: "确认投降" }).click();
  await expect(host.getByRole("heading", { name: /失败|战败/ })).toBeVisible();
  await expect(guest.getByRole("heading", { name: /胜利/ })).toBeVisible();
  await guest.getByRole("button", { name: "退出房间" }).click();
  await expect(guest.getByRole("button", { name: "新建对局" })).toBeVisible();
  await expect(guest.getByRole("button", { name: "继续对局" })).toHaveCount(0);
  await guest.close();
});
