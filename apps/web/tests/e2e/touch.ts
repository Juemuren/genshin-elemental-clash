import type { Locator, Page } from "@playwright/test";

export type SwipeOrigin = { x: number; y: number; dx: number; dy: number };

/**
 * 取元素内可接收触控滚动的起点，并把舞台/弹窗旋转换算成屏幕上的纵向。
 * 拖动区域会设置 touch-action: none，优先从边距或空隙开始滑动。
 */
export async function swipeOrigin(target: Locator): Promise<SwipeOrigin> {
  return target.evaluate((element) => {
    const rect = element.getBoundingClientRect();
    const insetX = Math.min(2, rect.width / 4);
    const insetY = Math.min(2, rect.height / 4);
    // 旋转加在最近的已变换祖先上，取该变换得到屏幕上的纵向。
    let matrix = new DOMMatrix();
    let node: Element | null = element;
    while (node) {
      const { transform } = getComputedStyle(node);
      if (transform && transform !== "none") {
        matrix = new DOMMatrix(transform);
        break;
      }
      node = node.parentElement;
    }
    const length = Math.hypot(matrix.c, matrix.d) || 1;
    const dx = matrix.c / length;
    const dy = matrix.d / length;
    // 手指沿纵向的正方向滑动（-dx, -dy）时查看更靠后的内容。
    const candidates = [
      [rect.left + rect.width / 2, rect.top + rect.height / 2],
      [rect.left + insetX, rect.top + rect.height / 2],
      [rect.right - insetX, rect.top + rect.height / 2],
      [rect.left + rect.width / 2, rect.top + insetY],
      [rect.left + rect.width / 2, rect.bottom - insetY],
    ];
    let best: { x: number; y: number; room: number } | undefined;
    for (const candidate of candidates) {
      const [x, y] = candidate ?? [];
      if (x === undefined || y === undefined) continue;
      const hit = document.elementFromPoint(x, y);
      if (!hit || (hit !== element && !element.contains(hit))) continue;
      let blocked = false;
      for (
        let node: Element | null = hit;
        node && node !== element.parentElement;
        node = node.parentElement
      ) {
        if (
          node instanceof HTMLElement &&
          (node.getAttribute("draggable") === "true" ||
            getComputedStyle(node).touchAction === "none")
        ) {
          blocked = true;
          break;
        }
      }
      if (blocked) continue;
      let roomX = 0;
      if (dx < 0) roomX = rect.right - x;
      else if (dx > 0) roomX = x - rect.left;
      let roomY = 0;
      if (dy < 0) roomY = rect.bottom - y;
      else if (dy > 0) roomY = y - rect.top;
      const room = Math.min(roomX || Infinity, roomY || Infinity);
      if (!best || room > best.room) best = { x, y, room };
    }
    return {
      x: best?.x ?? rect.left + rect.width / 2,
      y: best?.y ?? rect.top + rect.height / 2,
      dx,
      dy,
    };
  });
}

/**
 * 沿给定起点的纵向滑动，`distance` 为正值时查看更靠后的内容。
 * 用真实触摸事件验证手势，不支持无手势的脚本赋值。
 */
export async function swipeFrom(
  page: Page,
  origin: SwipeOrigin,
  distance = 120,
) {
  const client = await page.context().newCDPSession(page);
  const steps = 6;
  for (let i = 0; i <= steps; i++) {
    const offset = (distance * i) / steps;
    await client.send("Input.dispatchTouchEvent", {
      type: i ? "touchMove" : "touchStart",
      touchPoints: [
        {
          x: origin.x - origin.dx * offset,
          y: origin.y - origin.dy * offset,
        },
      ],
    });
  }
  // 松开前先停住，避免惯性滚动带走后续点击。
  await page.waitForTimeout(120);
  await client.send("Input.dispatchTouchEvent", {
    type: "touchEnd",
    touchPoints: [],
  });
  await client.detach();
}

/** 由浏览器合成的触控滚动手势，用于旋转舞台内的嵌套滚动区域。 */
export async function gestureScroll(
  page: Page,
  origin: SwipeOrigin,
  distance = 80,
) {
  const client = await page.context().newCDPSession(page);
  await client.send("Input.synthesizeScrollGesture", {
    x: Math.round(origin.x),
    y: Math.round(origin.y),
    xDistance: origin.dx * distance,
    yDistance: origin.dy * distance,
    gestureSourceType: "touch",
    speed: 800,
  });
  await client.detach();
}

/**
 * 沿元素自身的纵向滑动，`distance` 为正值时查看更靠后的内容。
 * 元素被旋转时按屏幕坐标换算方向，验证真实手势而不是脚本赋值。
 */
export async function swipe(page: Page, target: Locator, distance = 120) {
  await swipeFrom(page, await swipeOrigin(target), distance);
}
