import { expect, type Locator, test } from "@playwright/test";
import { assignGenerals } from "./general-selection";
import { expectPanelLayout } from "./panel-layout";

test.use({ hasTouch: true });

async function expectCharacterDetail(detail: Locator, confirm: Locator) {
  await expectPanelLayout({
    kind: "reading",
    body: detail.locator("dl").locator(".."),
    action: confirm,
    text: detail.locator("dd").first(),
    minFontSize: 14,
    minLines: 4,
    last: detail.locator("dd").last(),
  });
  const box = await confirm.boundingBox();
  expect(
    Math.round(Math.min(box?.width ?? 0, box?.height ?? 0)),
  ).toBeGreaterThanOrEqual(44);
}

for (const ratio of ["4:3", "16:9", "21:9"]) {
  test(`小屏国战选角在 ${ratio} 下可阅读技能并旋转后重新分配副将`, async ({
    page,
  }) => {
    await page.setViewportSize({ width: 568, height: 320 });
    await page.goto("/");
    const button = (name: string) =>
      page.getByRole("button", { name, exact: true });
    await button("设置").tap();
    await page.getByRole("combobox", { name: "宽高比" }).tap();
    await page.getByRole("option", { name: ratio, exact: true }).tap();
    await button("关闭").tap();
    await button("新建对局").tap();
    await button("国战模式").tap();
    await button("填满人机").tap();
    await button("无为人机").tap();
    await button("开始对局").tap();
    await assignGenerals(page, "tap");
    const confirm = page.getByRole("button", { name: "确认选角" });
    for (const size of [
      { width: 568, height: 320 },
      { width: 320, height: 568 },
    ]) {
      await page.setViewportSize(size);
      await expectCharacterDetail(page.locator("aside"), confirm);
    }
    await button("移出副将").tap();
    await expect(confirm).toBeDisabled();
    await button("副将").tap();
    await expect(confirm).toBeEnabled();
    await confirm.tap();
    await expect(confirm).toBeHidden();
  });
}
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
      await expectCharacterDetail(detail, confirm);
    }
    await confirm.tap();
    await expect(dialog).toBeHidden();
    await expect(page.getByRole("article", { name: "1 号位" })).toContainText(
      "珊瑚宫心海",
    );
  });
}
