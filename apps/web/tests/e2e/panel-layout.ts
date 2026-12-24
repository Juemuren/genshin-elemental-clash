import { expect, type Locator } from "@playwright/test";

type PanelContract = {
  body: Locator;
  action: Locator;
} & (
  | {
      kind: "reading";
      text: Locator;
      minLines: number;
      minFontSize?: number;
      last: Locator;
    }
  | { kind: "cards"; cards: Locator }
  | { kind: "controls"; controls: Locator }
);

export async function expectTouchTarget(target: Locator, min = 44) {
  // 边界框取屏幕上的实际尺寸，旋转时宽高互换，取较小边即可。
  const box = await target.boundingBox();
  expect(
    Math.round(Math.min(box?.width ?? 0, box?.height ?? 0)),
    "触控尺寸",
  ).toBeGreaterThanOrEqual(min);
}

export async function expectPanelLayout(panel: PanelContract) {
  const { body, action } = panel;
  // 先用实际可见范围排除祖先裁剪，再按旋转前的逻辑高度计算行数。
  await expect(body).toBeInViewport({ ratio: 0.99 });
  await expect(action).toBeInViewport({ ratio: 0.99 });
  const { height, overflow, fits } = await body.evaluate((el) => {
    const style = getComputedStyle(el);
    return {
      height:
        el.clientHeight -
        Number.parseFloat(style.paddingTop) -
        Number.parseFloat(style.paddingBottom),
      fits: el.scrollHeight <= el.clientHeight,
      overflow: el.scrollWidth - el.clientWidth,
    };
  });
  expect(overflow, "正文横向溢出量").toBeLessThanOrEqual(1);
  if (panel.kind === "controls") {
    expect(fits).toBe(true);
    await expect(panel.controls.first()).toBeVisible();
    for (const control of await panel.controls.all()) {
      await expect(control).toBeInViewport({ ratio: 0.99 });
    }
    return;
  }
  if (panel.kind === "reading") {
    const { lineHeight, fontSize } = await panel.text.evaluate((el) => {
      const rect = el.getBoundingClientRect();
      // 面积比不受舞台旋转影响。
      const scale = Math.sqrt(
        (rect.width * rect.height) / (el.clientWidth * el.clientHeight),
      );
      const style = getComputedStyle(el);
      return {
        lineHeight: Number.parseFloat(style.lineHeight),
        fontSize: Number.parseFloat(style.fontSize) * scale,
      };
    });
    if (panel.minFontSize !== undefined)
      expect(fontSize, "缩放后字号").toBeGreaterThanOrEqual(panel.minFontSize);
    if (!fits)
      expect(height / lineHeight, "正文可见行数").toBeGreaterThanOrEqual(
        panel.minLines,
      );
  }
  await expect(body).toHaveCSS("overflow-y", /auto|scroll/);
  await body.evaluate((el) => {
    el.scrollTop = 0;
  });
  if (panel.kind === "cards")
    await expect(panel.cards.first()).toBeInViewport({ ratio: 0.99 });
  await body.evaluate((el) => {
    el.scrollTop = el.scrollHeight;
  });
  await expect
    .poll(() =>
      body.evaluate((el) => el.scrollHeight - el.scrollTop - el.clientHeight),
    )
    .toBeLessThanOrEqual(1);
  if (panel.kind === "cards")
    await expect(panel.cards.last()).toBeInViewport({ ratio: 0.99 });
  else await expect(panel.last).toBeInViewport();
  await expect(action).toBeInViewport({ ratio: 0.99 });
}
