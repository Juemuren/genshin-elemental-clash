import styled from "@emotion/styled";

export const Modal = styled.dialog({
  "--w": "var(--dialog-width,100dvw)",
  "--h": "var(--dialog-height,100dvh)",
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
  "header,footer,output": {
    position: "absolute",
    zIndex: 1,
    background: "var(--panel)",
    borderRadius: 12,
    padding: "6px 12px",
  },
  header: {
    top: 12,
    right: "max(12px,env(safe-area-inset-right))",
    display: "flex",
    alignItems: "center",
    gap: 12,
    color: "var(--accent)",
  },
  button: { minHeight: 44, minWidth: 44 },
  footer: { right: "max(12px,env(safe-area-inset-right))", bottom: 12 },
  output: { bottom: 16 },
  p: { maxWidth: "min(65%,440px)", lineHeight: 1.6 },
  "svg[role=img]": {
    display: "block",

    height: "auto",
  },
  "&[data-show=true]": {
    gridTemplateColumns: "minmax(0,1fr) 200px",
    paddingInline: 16,
    "svg[role=img]": { width: "min(100%,calc(var(--h) - 32px),680px)" },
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
    width: "100vw",
    height: "100dvh",
    inset: "50% auto auto 50%",
    transform: "translate(-50%,-50%) rotate(-90deg)",
  },
  "@media (max-aspect-ratio: 6/5)": {
    "main:not([data-rotated=true]) &[data-show=true]": {
      gridTemplateColumns: "1fr",
      "svg[role=img]": { width: "min(100%,calc(var(--h) - 210px),680px)" },
    },
  },
});
