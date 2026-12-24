import { css, Global } from "@emotion/react";
import notoSansSC from "../../../../assets/fonts/NotoSansSC-Variable.woff2";
import { colorVariables } from "./theme";
import { radius, typography } from "./tokens";

const baseStyles = css({
  "@font-face": {
    fontFamily: '"Noto Sans SC"',
    fontStyle: "normal",
    fontWeight: "100 900",
    fontDisplay: "swap",
    src: `url(${notoSansSC}) format("woff2")`,
  },
  "@layer base": {
    ":root": {
      ...colorVariables,
      colorScheme: "dark",
      fontFamily: typography.family,
      color: "var(--text)",
      background: "var(--canvas)",
      fontSynthesis: "none",
    },
    "*": {
      boxSizing: "border-box",
    },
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
    button: {
      font: "inherit",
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
      outline: "2px solid var(--accent)",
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
  return <Global styles={baseStyles} />;
}
