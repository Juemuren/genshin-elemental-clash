import styled from "@emotion/styled";
import { dialogViewport, physicalViewport } from "../../shared/styles/mixins";
import { radius, spacing } from "../../shared/styles/tokens";

export const Modal = styled.dialog({
  "--w": dialogViewport.width,
  "--h": dialogViewport.height,
  position: "fixed",
  inset: "50% auto auto 50%",
  transform: "translate(-50%, -50%)",
  width: "var(--w)",
  height: "var(--h)",
  maxWidth: "none",
  maxHeight: "none",
  padding: 0,
  margin: 0,
  border: 0,
  overflow: "hidden",
  background: "var(--canvas)",
  color: "var(--text)",
  "&[open]": { display: "grid", placeItems: "center" },
  "&:has(> [data-command-hints])": {
    gridTemplateRows: "minmax(0,1fr) auto",
    "svg[role=img]": { maxHeight: "100%" },
  },
  header: {
    position: "absolute",
    zIndex: 1,
    background: "var(--panel)",
    borderRadius: radius["3xl"],
    top: 12,
    right: "max(12px,env(safe-area-inset-right))",
    display: "flex",
    alignItems: "center",
    gap: spacing.md,
    color: "var(--accent)",
  },
  button: { minHeight: 44, minWidth: 44 },
  p: {
    width: "min(680px,82%)",
    padding: "32px",
    fontSize: 19,
    lineHeight: 1.8,
    background: "var(--panel)",
    borderRadius: 16,
    border: "1px solid var(--border)",
  },
  "svg[role=img]": {
    display: "block",
    height: "auto",
  },
  "&[data-show=true]": {
    gridTemplateColumns: "minmax(0,1fr)",
    paddingInline: 88,
    "svg[role=img]": { width: "min(100%,calc(var(--h) - 8px),680px)" },
  },
  video: {
    position: "absolute",
    inset: 0,
    width: "100%",
    height: "100%",
    objectFit: "cover",
    background: "#000",
  },
  // 舞台模拟横屏时，视频本身已按浏览器视口定向，只旋转控件。
  "main[data-rotated=true] & video": {
    ...physicalViewport,
    inset: "50% auto auto 50%",
    transform: "translate(-50%,-50%) rotate(-90deg)",
  },
  "@media (max-aspect-ratio: 6/5)": {
    "main:not([data-rotated=true]) &[data-show=true]": {
      paddingInline: 16,
      "svg[role=img]": { width: "min(100%,calc(var(--h) - 164px),680px)" },
    },
  },
});
