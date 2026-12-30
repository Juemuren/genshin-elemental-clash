import { expect, type Locator, type Page } from "@playwright/test";
import { screenBox, screenBoxes, screenPoint, screenSize } from "./geometry";
import { gestureScroll, swipeFrom, swipeOrigin } from "./touch";

export async function expectHintRow(host: Locator) {
  const hints = host.locator("[data-command-hints]");
  await expect(hints).toBeInViewport({ ratio: 1 });
  const caps = await screenBoxes(hints.locator("kbd"));
  expect(caps.length).toBeGreaterThan(1);
  expect(new Set(caps.map((cap) => cap.top)).size).toBe(1);
  const bounds = await screenBox(host);
  for (const cap of caps) {
    expect(cap.left).toBeGreaterThanOrEqual(bounds.left - 1);
    expect(cap.right).toBeLessThanOrEqual(bounds.right + 1);
  }
}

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
  const { width, height } = screenSize(await screenBox(target));
  expect(
    Math.round(Math.min(width, height)),
    "触控尺寸",
  ).toBeGreaterThanOrEqual(min);
}

/**
 * 元素与视口及所有裁剪祖先的交集占自身边界框的比例。
 * 顶层元素不受模态框以上的祖先裁剪，遇到所属的顶层元素后停止上溯。
 */
export async function visibleRatio(locator: Locator) {
  return locator.evaluate((el) => {
    const intersect = (
      a: { left: number; top: number; right: number; bottom: number },
      b: { left: number; top: number; right: number; bottom: number },
    ) => ({
      left: Math.max(a.left, b.left),
      top: Math.max(a.top, b.top),
      right: Math.min(a.right, b.right),
      bottom: Math.min(a.bottom, b.bottom),
    });
    const rect = el.getBoundingClientRect();
    let clip = {
      left: 0,
      top: 0,
      right: innerWidth,
      bottom: innerHeight,
    };
    const topLayer = el.closest("dialog:modal, :popover-open");
    for (let node = el.parentElement; node; node = node.parentElement) {
      const style = getComputedStyle(node);
      if (style.overflowX !== "visible" || style.overflowY !== "visible") {
        const box = node.getBoundingClientRect();
        clip = intersect(clip, {
          left: box.left,
          top: box.top,
          right: box.right,
          bottom: box.bottom,
        });
      }
      if (node === topLayer) break;
    }
    const visible = intersect(rect, clip);
    const area = Math.max(0, rect.width) * Math.max(0, rect.height);
    const shown =
      Math.max(0, visible.right - visible.left) *
      Math.max(0, visible.bottom - visible.top);
    return area ? shown / area : 0;
  });
}

export async function expectInVisibleArea(locator: Locator, message: string) {
  expect(await visibleRatio(locator), message).toBeGreaterThanOrEqual(0.99);
}

async function scrollByGesture(page: Page, body: Locator) {
  const coarse = await page.evaluate(
    () => matchMedia("(pointer: coarse)").matches,
  );
  if (coarse) {
    const origin = await swipeOrigin(body);
    await swipeFrom(page, origin, 80);
    await page.waitForTimeout(120);
    if ((await body.evaluate((el) => el.scrollTop)) > 0) return;
    // 旋转舞台内的嵌套滚动对合成触摸事件不响应，退回浏览器合成的触控手势。
    const point = screenPoint(await screenBox(body, "滚动区域不可见"));
    await gestureScroll(
      page,
      {
        x: point.x,
        y: point.y,
        dx: origin.dx,
        dy: origin.dy,
      },
      80,
    );
    await page.waitForTimeout(120);
    return;
  }
  const point = screenPoint(await screenBox(body, "滚动区域不可见"));
  await page.mouse.move(point.x, point.y);
  await page.mouse.wheel(0, 120);
}

async function expectActionReachable(action: Locator) {
  await expectInVisibleArea(action, "操作区域可见范围");
  const hit = await action.evaluate((el) => {
    const rect = el.getBoundingClientRect();
    const found = document.elementFromPoint(
      rect.left + rect.width / 2,
      rect.top + rect.height / 2,
    );
    return {
      hit: found === el || (found !== null && el.contains(found)),
      found: found?.tagName ?? null,
    };
  });
  expect(hit.hit, `操作区域未被遮挡（命中 ${hit.found}）`).toBe(true);
  const { width, height } = screenSize(await screenBox(action));
  expect(width, "操作区域宽度").toBeGreaterThan(0);
  expect(height, "操作区域高度").toBeGreaterThan(0);
}

export async function expectRoomSeats(seats: Locator) {
  await expect(seats).toHaveCount(8);
  for (const seat of await seats.all()) {
    await expectInVisibleArea(seat, "八个座位无需滚动");
    const bounds = await screenBox(seat);
    for (const button of await seat.getByRole("button").all()) {
      const box = await screenBox(button);
      expect(
        Math.min(
          box.left - bounds.left,
          box.top - bounds.top,
          bounds.right - box.right,
          bounds.bottom - box.bottom,
        ),
        "座位操作不超出边框",
      ).toBeGreaterThanOrEqual(0);
    }
  }
}
export const fullscreenViewports = [
  { width: 798, height: 384 },
  { width: 384, height: 685 },
] as const;

export async function renderedTypography(target: Locator) {
  return target.evaluate((el) => {
    if (!(el instanceof HTMLElement)) throw new Error("字号测量需要 HTML 元素");
    const rect = el.getBoundingClientRect();
    // 面积比不受舞台旋转影响。
    const scale = Math.sqrt(
      (rect.width * rect.height) / (el.offsetWidth * el.offsetHeight),
    );
    const style = getComputedStyle(el);
    return {
      lineHeight: Number.parseFloat(style.lineHeight) * scale,
      fontSize: Number.parseFloat(style.fontSize) * scale,
    };
  });
}

/** 检查设置项中的文本不越界，且不与所在行的控件重叠。 */
export async function inspectSettingsRows(panel: Locator) {
  return panel.evaluate((el) => {
    const rows = [...el.children];
    const controlsInRow = (row: Element) => [
      ...row.querySelectorAll("button, input, [role=combobox]"),
    ];
    const textRects = (row: Element) => {
      const rects: DOMRect[] = [];
      const controls = controlsInRow(row);
      const walker = document.createTreeWalker(row, NodeFilter.SHOW_TEXT);
      for (let node = walker.nextNode(); node; node = walker.nextNode()) {
        // 控件自身的标签文字不能算作与它重叠。
        if (
          node.parentElement &&
          controls.some((control) => control.contains(node.parentElement))
        )
          continue;
        const range = document.createRange();
        range.selectNodeContents(node);
        rects.push(...Array.from(range.getClientRects()));
      }
      return rects;
    };
    return {
      overflow: el.scrollWidth - el.clientWidth,
      rows: rows.map((row) => {
        const box = row.getBoundingClientRect();
        const texts = textRects(row);
        const outside = texts.filter(
          (rect) => rect.right > box.right + 1 || rect.left < box.left - 1,
        ).length;
        // 文本与控件不能互相遮挡，换行后各自在自己的位置上。
        const controls = controlsInRow(row).map((control) =>
          control.getBoundingClientRect(),
        );
        const overlaps = texts.filter((text) =>
          controls.some(
            (control) =>
              text.right > control.left + 1 &&
              text.left < control.right - 1 &&
              text.bottom > control.top + 1 &&
              text.top < control.bottom - 1,
          ),
        ).length;
        return {
          tag: row.tagName,
          outside,
          overlaps,
          fits: row.scrollHeight <= row.clientHeight + 1,
        };
      }),
    };
  });
}

export async function expectDialogFieldSpacing(page: Page) {
  // 旋转期间弹窗与控件的测量可能跨帧，重新读取整组边界框。
  await expect(() => checkDialogFieldSpacing(page)).toPass({ timeout: 2000 });
}

async function checkDialogFieldSpacing(page: Page) {
  for (const dialog of await page.getByRole("dialog").all()) {
    const titles = dialog.locator(":scope > header:visible");
    for (const title of await titles.all()) {
      await expect(title).toHaveCSS("border-bottom-width", "0px");
    }
    const fields = await dialog
      .locator(
        "input:visible, textarea:visible, select:visible, [role=combobox]:visible",
      )
      .all();
    if (!fields.length) continue;
    const frame = await screenBox(dialog);
    const headers = await screenBoxes(titles);
    for (const control of fields) {
      // 滚动区之外的控件不参与当前可见布局。
      if ((await visibleRatio(control)) < 0.99) continue;
      const field = await screenBox(control);
      const inset = Math.min(
        field.left - frame.left,
        frame.right - field.right,
        field.top - frame.top,
        frame.bottom - field.bottom,
      );
      expect(
        inset,
        "表单控件与弹窗外框的距离（含 1px 外框）",
      ).toBeGreaterThanOrEqual(13);
      for (const header of headers) {
        // 旋转后标题栏可能位于屏幕侧边。
        const gap = Math.max(
          field.top - header.bottom,
          header.left - field.right,
          field.left - header.right,
          header.top - field.bottom,
        );
        expect(gap, "表单控件与标题栏的间距").toBeGreaterThanOrEqual(12);
      }
    }
  }
}

export async function expectPanelLayout(page: Page, panel: PanelContract) {
  const { body, action } = panel;
  // 正文可见范围取滚动区与祖先裁剪区域、视口的交集。
  await expectInVisibleArea(body, "正文可见范围");
  await expectInVisibleArea(action, "操作区域可见范围");
  await expectDialogFieldSpacing(page);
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
  if (panel.kind === "reading") {
    const { lineHeight, fontSize } = await renderedTypography(panel.text);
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
    await expectInVisibleArea(panel.cards.first(), "首项可见范围");
  if (!fits) {
    // 先用真实手势滚动一小段，验证内容能随触控或滚轮移动。
    await scrollByGesture(page, body);
    await expect
      .poll(() => body.evaluate((el) => el.scrollTop))
      .toBeGreaterThan(0);
  }
  await body.evaluate((el) => {
    el.scrollTop = el.scrollHeight;
  });
  await expect
    .poll(() =>
      body.evaluate((el) => el.scrollHeight - el.scrollTop - el.clientHeight),
    )
    .toBeLessThanOrEqual(1);
  if (panel.kind === "cards")
    await expectInVisibleArea(panel.cards.last(), "末项可见范围");
  else if (panel.kind === "controls") {
    await expect(panel.controls.first()).toBeVisible();
    for (const control of await panel.controls.all()) {
      await control.evaluate((el) => el.scrollIntoView({ block: "center" }));
      await expectInVisibleArea(control, "滚动后控件可见范围");
    }
  } else await expect(panel.last).toBeInViewport();
  await expectActionReachable(action);
}
