import { expect, test } from "@playwright/test";

test.use({ hasTouch: true });
for (const [width, height] of [
  [568, 320],
  [667, 375],
  [844, 390],
] as const) {
  test(`训练选角在 ${width} × ${height} 横屏和旋转后可阅读技能并确认`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height });
    await page.goto("/");
    await page.getByRole("button", { name: "新建对局" }).tap();
    await page.getByRole("button", { name: "选择角色" }).first().tap();
    const dialog = page.getByRole("dialog", { name: "选择玩家角色" });
    await dialog.getByRole("searchbox").fill("珊瑚宫心海");
    await dialog.getByRole("button", { name: /珊瑚宫心海/ }).tap();
    const detail = dialog.locator("aside");
    const confirm = detail.getByRole("button", { name: "确认选角" });
    for (const size of [
      { width, height },
      { width: height, height: width },
    ]) {
      await page.setViewportSize(size);
      await expect(dialog).toBeInViewport({ ratio: 0.99 });
      await expect(confirm).toBeInViewport({ ratio: 0.99 });
      await expect(detail).toBeInViewport({ ratio: 0.99 });
      await expect
        .poll(() =>
          detail
            .locator("dd")
            .first()
            .evaluate((el) => {
              const body = el.closest("dl")?.parentElement;
              if (!body || body.scrollWidth > body.clientWidth) return 0;
              return (
                body.clientHeight /
                Number.parseFloat(getComputedStyle(el).lineHeight)
              );
            }),
        )
        .toBeGreaterThanOrEqual(4);
      const last = detail.locator("dd").last();
      await last.evaluate((el) => el.scrollIntoView({ block: "end" }));
      await expect
        .poll(() =>
          last.evaluate((el) => {
            const body = el.closest("dl")?.parentElement;
            return body
              ? body.scrollHeight - body.scrollTop - body.clientHeight
              : Infinity;
          }),
        )
        .toBeLessThanOrEqual(1);
      await expect(last).toBeInViewport();
    }
    await confirm.tap();
    await expect(dialog).toBeHidden();
    await expect(page.getByRole("article", { name: "1 号位" })).toContainText(
      "珊瑚宫心海",
    );
  });
}
