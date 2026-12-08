import { css, Global } from "@emotion/react";
import { theme } from "./theme";

const baseStyles = css({
  "@layer base": {
    ":root": {
      ...Object.fromEntries(
        Object.entries(theme.palette).map(([key, value]) => [
          `--${key}`,
          value,
        ]),
      ),
      colorScheme: "dark",
      fontFamily: '"Segoe UI", "Microsoft YaHei", sans-serif',
      color: "var(--text)",
      background: "var(--canvas)",
      fontSynthesis: "none",
    },
    "*": {
      boxSizing: "border-box",
    },
    body: {
      margin: "0",
      overflow: "hidden",
      overscrollBehavior: "none",
      background:
        "radial-gradient(ellipse at 20% 0%, var(--canvas-glow), transparent 55%), var(--canvas)",
      minHeight: "100vh",
    },
    button: {
      font: "inherit",
      color: "inherit",
      cursor: "pointer",
      border: "1px solid var(--button-border)",
      borderRadius: "8px",
      background: "var(--button)",
      padding: "0.6rem 0.9rem",
    },
    "button:disabled": {
      cursor: "default",
      opacity: "0.62",
    },
    "button:hover:not(:disabled)": {
      borderColor: "var(--gold)",
    },
    ":focus-visible": {
      outline: "2px solid var(--gold)",
      outlineOffset: "3px",
    },
    "h1, h2, p": {
      margin: "0",
    },
    h1: {
      fontSize: "clamp(2rem, 5vw, 3.15rem)",
      lineHeight: "1.1",
    },
    h2: {
      fontSize: "1.125rem",
    },
    p: {
      color: "var(--muted)",
      lineHeight: "1.6",
    },
  },
});

export function GlobalStyles() {
  return <Global styles={baseStyles} />;
}
