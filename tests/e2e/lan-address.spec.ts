import { networkInterfaces } from "node:os";
import { expect, test } from "@playwright/test";

test.describe("默认 WebRTC 设置", () => {
  test("房主提供本机局域网 IPv4，客人保持自动寻址", async ({
    page: host,
    browser,
  }) => {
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
      await p.goto("/");
      await p.getByRole("button", { name: "局域网联机" }).click();
    }
    await guest.getByText("加入房间").click();
    const offer = host.getByLabel("分享邀请码");
    await expect(offer).toHaveValue(/candidate:/);
    test.skip(
      !(await offer.inputValue()).includes(".local"),
      "浏览器已提供真实 IP",
    );
    const field = host.getByLabel(/本机局域网 IPv4/);
    await field.fill("999.0.0.1");
    await expect(host.getByRole("button", { name: "复制" })).toBeDisabled();
    await field.fill(ip);
    expect((await offer.inputValue()).includes(ip)).toBe(true);
    await guest.getByLabel("接收邀请码").fill(await offer.inputValue());
    const answer = guest.getByLabel("分享回信码");
    await expect(answer).toHaveValue(/candidate:/);
    await host.getByLabel("接收回信码").fill(await answer.inputValue());
    await expect(
      host.getByRole("heading", { name: "选择出战角色" }),
    ).toBeVisible();
    await expect(guest.getByText("等待对方选角…")).toBeVisible();
    await guest.close();
  });
});
