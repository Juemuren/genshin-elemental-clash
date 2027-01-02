import { css } from "@emotion/react";
import { openMenuSelector } from "../shared/input/scene";
import {
  rotatedDialogViewport,
  stageSize,
  stageTouchSize,
} from "../shared/styles/mixins";
export const viewport = css({
  position: "fixed",
  inset: 0,
  overflow: "clip",
  background:
    "radial-gradient(ellipse at center, var(--canvas-glow), var(--canvas-edge) 75%)",
});
export const stage = css({
  [`&:has(${openMenuSelector}) [data-command-hints]`]: { visibility: "hidden" },
  "& [data-key-slot]": { display: "contents" },
  "& [data-moving=true]": { boxShadow: "inset 0 0 0 4px var(--accent)" },
  "& [data-nav-focus]:is(:focus,:disabled), &[data-navigating=true]:not(:has([data-nav-focus]:is(:focus,:disabled))) [data-cursor=true]":
    { outline: "3px solid #ffcf55 !important", outlineOffset: -3, zIndex: 4 },
  "&[data-navigating=true] [data-cursor=true] > button": { opacity: 1 },
  position: "absolute",
  top: "50%",
  left: "50%",
  height: 720,
  // 原生模态框和弹出层位于浏览器顶层，不随舞台的 transform 旋转。
  '&[data-rotated="true"]': {
    ...rotatedDialogViewport,
    "& dialog:modal, & :popover-open": {
      positionArea: "none",
      inset: "50% auto auto 50%",
      margin: 0,
      maxWidth: "none",
      transform: "translate(-50%, -50%) rotate(90deg)",
    },
  },
  background: "var(--canvas)",
  display: "grid",
  "--header-height": `max(46px, ${stageTouchSize})`,
  "@media (pointer: coarse)": {
    "--header-height": `max(${stageSize({ base: 46, limit: 58 })}, ${stageTouchSize})`,
  },
  gridTemplateRows: "var(--header-height) minmax(0, 1fr)",
  overflow: "clip",
});
