import { css, Global } from "@emotion/react";
import { theme } from "./theme";
import "./style.css";

const themeVariables = css({
  ":root": Object.fromEntries(
    Object.entries(theme.palette).map(([key, value]) => [`--${key}`, value]),
  ),
});

export function GlobalStyles() {
  return <Global styles={themeVariables} />;
}
