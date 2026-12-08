import { css } from "@emotion/react";
export const panel = css({
  border: "1px solid var(--line)",
  background: "var(--panel)",
  borderRadius: "12px",
  padding: "1rem",
});

export const panelScrollbar = css({
  scrollbarWidth: "thin",
  scrollbarColor: "var(--panel-scroll-thumb) var(--meter-track)",
});
