import { expect, type Locator } from "@playwright/test";

declare const screenBoxBrand: unique symbol;
declare const logicalSizeBrand: unique symbol;

/** 屏幕坐标系中的边界框，受舞台旋转影响。 */
export type ScreenBox = {
  readonly [screenBoxBrand]: true;
  readonly left: number;
  readonly top: number;
  readonly right: number;
  readonly bottom: number;
};

/** 逻辑坐标系中的尺寸，已抵消舞台旋转。 */
export type LogicalSize = {
  readonly [logicalSizeBrand]: true;
  readonly width: number;
  readonly height: number;
};

export type LogicalAxis = "width" | "height";

// 精确契约允许布局舍入误差，字体排版在不同平台上的字形宽度允许更大误差。
export const tolerance = {
  contract: 1,
  font: 2,
} as const;

type RectSource = {
  x: number;
  y: number;
  width: number;
  height: number;
};

function fromRect(rect: RectSource): ScreenBox {
  return {
    left: rect.x,
    top: rect.y,
    right: rect.x + rect.width,
    bottom: rect.y + rect.height,
  } as ScreenBox;
}

export async function screenBox(
  locator: Locator,
  message = "元素不可见",
): Promise<ScreenBox> {
  const box = await locator.boundingBox();
  if (!box) throw new Error(message);
  return fromRect(box);
}

export async function screenBoxes(locator: Locator): Promise<ScreenBox[]> {
  const rects = await locator.evaluateAll((nodes) =>
    nodes.map((node) => {
      const rect = node.getBoundingClientRect();
      return {
        x: rect.x,
        y: rect.y,
        width: rect.width,
        height: rect.height,
      };
    }),
  );
  return rects.map(fromRect);
}

export function screenMaxSide(box: ScreenBox) {
  const { width, height } = screenSize(box);
  return Math.max(width, height);
}

export function screenSize(box: ScreenBox) {
  return {
    width: box.right - box.left,
    height: box.bottom - box.top,
  };
}

export function screenPoint(box: ScreenBox, xRatio = 0.5, yRatio = 0.5) {
  const { width, height } = screenSize(box);
  return {
    x: box.left + width * xRatio,
    y: box.top + height * yRatio,
  };
}

export async function expectCenteredMenu(menu: Locator) {
  const center = screenPoint(await screenBox(menu));
  const viewport = await menu.evaluate(() => ({
    width: innerWidth,
    height: innerHeight,
  }));
  expectWithin(center.x, viewport.width / 2, tolerance.contract);
  expectWithin(center.y, viewport.height / 2, tolerance.contract);
}

export function logicalSize(box: ScreenBox, rotated: boolean): LogicalSize {
  const { width, height } = screenSize(box);
  return (
    rotated ? { width: height, height: width } : { width, height }
  ) as LogicalSize;
}

export function logicalLength(
  box: ScreenBox,
  rotated: boolean,
  axis: LogicalAxis,
) {
  return logicalSize(box, rotated)[axis];
}

export function expectWithin(
  actual: number,
  expected: number,
  limit: number,
  message?: string,
) {
  expect(Math.abs(actual - expected), message).toBeLessThan(limit);
}

export function expectSameLogicalAxis(
  actual: ScreenBox,
  expected: ScreenBox,
  rotated: boolean,
  axis: LogicalAxis,
  limit: number,
  message?: string,
) {
  expectWithin(
    logicalLength(actual, rotated, axis),
    logicalLength(expected, rotated, axis),
    limit,
    message,
  );
}

export async function renderedTextBox(button: Locator): Promise<ScreenBox> {
  const box = await button.evaluate((element) => {
    const range = document.createRange();
    const text = Array.from(element.childNodes).find(
      (node) => node.nodeType === Node.TEXT_NODE && node.textContent?.trim(),
    );
    if (!text) throw new Error("按钮缺少文字");
    range.selectNodeContents(text);
    const { x, y, width, height } = range.getBoundingClientRect();
    return { x, y, width, height };
  });
  return fromRect(box);
}

export async function expectButtonBoundary(button: Locator) {
  const matches = await button.evaluate((el) => {
    const { left, right, top, bottom, width, height } =
      el.getBoundingClientRect();
    const x = left + width / 2;
    const y = top + height / 2;
    const hit = (px: number, py: number) =>
      el.contains(document.elementFromPoint(px, py));
    return [1, -1].every((d) =>
      [
        hit(left + d, y),
        hit(right - d, y),
        hit(x, top + d),
        hit(x, bottom - d),
      ].every((inside) => inside === d > 0),
    );
  });
  expect(matches, "按钮边界内可点，边界外不可点").toBe(true);
}

/** 元素自身和最近顶层容器在屏幕上的累计旋转角度。 */
export async function elementRotation(locator: Locator) {
  return locator.evaluate((node) => {
    const angle = (el: Element) =>
      new DOMMatrix(getComputedStyle(el).transform).b;
    return angle(node) + angle(node.closest("dialog") ?? document.body);
  });
}
