import { type CSSObject, css, Global } from "@emotion/react";
import { fontFaceStyle } from "../../../../../assets/fonts";
import gameFont from "../../../../../assets/fonts/NotoSansSC-Game.woff2";
import menuFont from "../../../../../assets/fonts/NotoSansSC-Menu.woff2";
import notoSansSC from "../../../../../assets/fonts/NotoSansSC-Variable.woff2";
import ranges from "../../../../../assets/fonts/ranges.json";
import { colorVariables } from "./theme";
import { focusOutlineWidth, radius, typography } from "./tokens";

const fontStyles = [
  { ...fontFaceStyle(menuFont), unicodeRange: ranges.menu },
  { ...fontFaceStyle(gameFont), unicodeRange: ranges.game },
  { ...fontFaceStyle(notoSansSC), unicodeRange: ranges.remaining },
].map((face) => css({ "@font-face": face }));

const baseStyles = css({
  "[role=alert]": { color: "var(--danger)" },
  "@layer base": {
    ":root": {
      ...colorVariables,
      colorScheme: "dark",
      fontFamily: typography.family,
      // 无单位行高随字号缩放，切换字体时不再依赖字体自身的行距。
      lineHeight: typography.lineHeight.reading,
      color: "var(--text)",
      background: "var(--canvas)",
      fontSynthesis: "none",
    } satisfies CSSObject & { lineHeight: number },
    "*": {
      boxSizing: "border-box",
    },
    // 顶层弹窗按视口排版，隔离舞台内局部字号补偿。
    "dialog:modal": { fontSize: "1rem" },
    body: {
      userSelect: "none",
      margin: "0",
      overflow: "hidden",
      overscrollBehavior: "none",
      background:
        "radial-gradient(ellipse at 20% 0%, var(--canvas-glow), transparent 55%), var(--canvas)",
      minHeight: "100vh",
    },
    "input, textarea, [contenteditable]:not([contenteditable=false])": {
      userSelect: "text",
    },
    "button, input, textarea, select": { font: "inherit" },
    button: {
      color: "inherit",
      cursor: "pointer",
      border: "1px solid var(--control-border)",
      borderRadius: radius.lg,
      background: "var(--control)",
      padding: "0.6rem 0.9rem",
    },
    "button:disabled": {
      cursor: "default",
      opacity: "0.62",
    },
    "button:hover:not(:disabled)": {
      borderColor: "var(--accent)",
    },
    ":focus-visible": {
      outline: `${focusOutlineWidth}px solid var(--accent)`,
      outlineOffset: "3px",
    },
    "h1, h2, p": {
      margin: "0",
    },
    h1: {
      fontSize: typography.size.title,
      lineHeight: typography.lineHeight.tight,
    },
    h2: {
      fontSize: typography.size.heading,
    },
    p: {
      color: "var(--text-muted)",
      lineHeight: typography.lineHeight.relaxed,
    },
  },
});

export function GlobalStyles() {
  return <Global styles={[...fontStyles, baseStyles]} />;
}
