import { css } from "@emotion/react";
import { radius } from "./tokens";

// 舞台内的面板按屏幕上的实际尺寸排版，抵消舞台整体缩放。
export const stageZoom = "clamp(1, calc(1 / var(--stage-scale, 1)), 3)";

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
    height: layout.height === "content" ? "auto" : height,
    maxHeight: height,
    maxWidth: "none",
    overflow: layout.scroll === "dialog" ? "auto" : "hidden",
  };
}
export const panel = css({
  border: "1px solid var(--border)",
  background: "var(--panel)",
  borderRadius: radius["3xl"],
  padding: "1rem",
});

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

export const choiceMenu = css({
  maxHeight: "calc(var(--dialog-height, 100dvh) - 32px)",
  overflowY: "auto",
  overscrollBehavior: "contain",
  background: "var(--panel)",
  color: "var(--text)",
  border: "1px solid var(--control-border)",
  borderRadius: 12,
  padding: 8,
  "& > button": {
    display: "flex",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
    textAlign: "left",
    border: 0,
    background: "transparent",
    outlineOffset: -2,
    "& svg": { flexShrink: 0 },
    width: "100%",
    padding: "12px",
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
