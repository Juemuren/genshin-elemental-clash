import { css } from "@emotion/react";
import { radius } from "./tokens";
export const panel = css({
  border: "1px solid var(--border)",
  background: "var(--panel)",
  borderRadius: radius["3xl"],
  padding: "1rem",
});

export const panelScrollbar = css({
  scrollbarWidth: "thin",
  scrollbarColor: "var(--scroll-thumb) var(--inset)",
});
