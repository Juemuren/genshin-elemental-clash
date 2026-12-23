import { css } from "@emotion/react";
import { radius } from "./tokens";

export function dialogSize(width: number, height: number, inset = 12) {
  return {
    width: `min(${width}px, calc(var(--dialog-width, 100vw) - ${2 * inset}px))`,
    height: `min(${height}px, calc(var(--dialog-height, 100dvh) - ${2 * inset}px))`,
    maxHeight: "none",
    maxWidth: "none",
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
