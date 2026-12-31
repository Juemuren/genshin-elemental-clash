import { expect, test } from "vitest";
import { dialogLayout } from "../../src/shared/styles/mixins";

test("内容弹窗按内容高度收缩并受视口高度限制", () => {
  const layout = dialogLayout({
    width: 400,
    height: "content",
    scroll: "dialog",
  });
  // 顶层 dialog 的自动高度会铺满 max-height，必须显式收缩到内容高度。
  expect(layout.height).toBe("fit-content");
  expect(layout.maxHeight).toBe("calc(var(--dialog-height, 100dvh) - 24px)");
});

test("指定最大高度的内容弹窗同时受视口高度限制", () => {
  const layout = dialogLayout({
    width: 680,
    height: "content",
    maxHeight: 560,
    scroll: "body",
  });
  expect(layout.height).toBe("fit-content");
  expect(layout.maxHeight).toBe(
    "min(560px, calc(var(--dialog-height, 100dvh) - 24px))",
  );
});

test("固定高度弹窗按视口高度收缩", () => {
  const layout = dialogLayout({ width: 560, height: 408, scroll: "body" });
  expect(layout.height).toBe(
    "min(408px, calc(var(--dialog-height, 100dvh) - 24px))",
  );
  expect(layout.maxHeight).toBe(layout.height);
});
