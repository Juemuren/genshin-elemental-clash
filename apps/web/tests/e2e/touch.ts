import type { Locator, Page } from "@playwright/test";

/**
 * 沿元素自身的纵向滑动，`distance` 为正值时查看更靠后的内容。
 * 元素被旋转时按屏幕坐标换算方向，验证真实手势而不是脚本赋值。
 */
export async function swipe(page: Page, target: Locator, distance = 120) {
  const origin = await target.evaluate((element) => {
    const rect = element.getBoundingClientRect();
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
    return {
      x: rect.left + rect.width / 2,
      y: rect.top + rect.height / 2,
      dx: matrix.c / length,
      dy: matrix.d / length,
    };
  });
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
