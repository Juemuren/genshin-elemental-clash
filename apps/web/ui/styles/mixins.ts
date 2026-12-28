import { css } from "@emotion/react";
import { choiceButtonContract, denseTouchTarget } from "./contracts";
import { focusOutlineWidth } from "./tokens";

// 仅放大指定尺寸，保留舞台坐标、分栏和留白。
export function stageSize({
  base,
  limit,
  screenMin,
}: {
  /** 舞台未缩放时的基础尺寸（px）。 */
  base: number;
  /** 补偿后的舞台布局上限（px）。 */
  limit: number;
  /** 屏幕上的目标下限（px），仍受布局上限约束。 */
  screenMin?: number;
}) {
  const scale = "var(--stage-scale, 1)";
  const preferred = `${base}px * sqrt(1 / ${scale})`;
  // 屏幕下限只补偿指定尺寸，极小视口仍由布局上限约束。
  const size =
    screenMin === undefined
      ? preferred
      : `max(${preferred}, ${screenMin}px / ${scale})`;
  return `clamp(${base}px, ${size}, ${limit}px)`;
}

const { screenMin, maxScale } = denseTouchTarget;
export const stageTouchSize = `clamp(${screenMin}px, ${screenMin}px / var(--stage-scale, 1), ${screenMin * maxScale}px)`;

// 舞台内的面板按屏幕上的实际尺寸排版，抵消舞台整体缩放。
export const stageZoom = "clamp(1, calc(1 / var(--stage-scale, 1)), 3)";

// 顶层元素使用的逻辑视口尺寸：模拟横屏时由舞台旋转补偿交换宽高。
export const dialogViewport = {
  width: "var(--dialog-width, 100dvw)",
  height: "var(--dialog-height, 100dvh)",
} as const;

export const physicalViewport = {
  width: "100vw",
  height: "100dvh",
} as const;

export const rotatedDialogViewport = {
  "--dialog-width": "100dvh",
  "--dialog-height": "100vw",
} as const;

/** 居中的浮动元素按逻辑视口宽度收敛的最大宽度。 */
export function floatingWidth(max: number, inset: number) {
  return `min(${max}px, calc(${dialogViewport.width} - ${2 * inset}px))`;
}

/** 弹窗内随逻辑视口高度伸缩的内容高度。 */
export function dialogBoundHeight(min: number, reserved: number, max: number) {
  return `clamp(${min}px, calc(${dialogViewport.height} - ${reserved}px), ${max}px)`;
}

type DialogLayout = {
  width: number;
  inset?: number;
  inlineInset?: number;
} & (
  | { scroll: "body"; height: number; maxHeight?: never }
  | { scroll: "body" | "dialog"; height: "content"; maxHeight?: number }
);

export function dialogLayout(layout: DialogLayout) {
  const { width, inset = 12, inlineInset = inset } = layout;
  const available = `calc(var(--dialog-height, 100dvh) - ${2 * inset}px)`;
  const limit = layout.height === "content" ? layout.maxHeight : layout.height;
  const height =
    limit === undefined ? available : `min(${limit}px, ${available})`;
  return {
    width: `min(${width}px, calc(var(--dialog-width, 100vw) - ${2 * inlineInset}px))`,
    // 顶层 dialog 的 height: auto 会铺满 max-height，内容高度需显式 fit-content。
    height: layout.height === "content" ? "fit-content" : height,
    maxHeight: height,
    maxWidth: "none",
    overflow: layout.scroll === "dialog" ? "auto" : "hidden",
  };
}

export const panelScrollbar = css({
  scrollbarWidth: "thin",
  scrollbarColor: "var(--scroll-thumb) transparent",
});

export const scrollBody = css(panelScrollbar, {
  minHeight: 0,
  minWidth: 0,
  overflowY: "auto",
  overscrollBehavior: "contain",
});

type ChoiceLength = `${number}em`;

// 菜单间距随文字缩放。
const choiceSize = {
  inset: "0.5em",
  gap: "0.75em",
  padding: "0.75em",
} satisfies Record<"inset" | "gap" | "padding", ChoiceLength>;

export function choiceMenu(host: "stage" | "viewport") {
  return css({
    width: host === "stage" ? "max-content" : floatingWidth(320, 16),
    fontSize:
      host === "stage" ? "calc(1em * var(--stage-scale, 1))" : "inherit",
    maxHeight: "calc(var(--dialog-height, 100dvh) - 32px)",
    overflowY: "auto",
    overscrollBehavior: "contain",
    background: "var(--panel)",
    color: "var(--text)",
    border: "1px solid var(--control-border)",
    borderRadius: 12,
    padding: choiceSize.inset,
    "& > button": host === "viewport" && {
      display: "flex",
      alignItems: "center",
      justifyContent: "space-between",
      gap: choiceSize.gap,
      textAlign: "left",
      border: 0,
      background: "transparent",
      outlineOffset: -focusOutlineWidth,
      "& svg": {
        flexShrink: 0,
        width: choiceButtonContract.icon,
        height: choiceButtonContract.icon,
      },
      width: "100%",
      padding: choiceSize.padding,
      minHeight: 44,
      cursor: "pointer",
      borderRadius: 6,
      overflowWrap: "anywhere",
      "&:hover": { background: "var(--control)" },
      "&[aria-selected=true], &[aria-current=true]": {
        background: "var(--selection)",
        color: "var(--accent)",
      },
    },
  });
}
