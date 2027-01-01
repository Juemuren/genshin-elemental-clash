import { css } from "@emotion/react";
import { stageSize } from "../../shared/styles/mixins";
import { spacing } from "../../shared/styles/tokens";
export const header = css({
  position: "relative",
  fontSize: stageSize({ base: 16, limit: 27, screenMin: 13 }),
  "@media (pointer: coarse)": {
    "& > div > button": {
      minHeight: "var(--header-height)",
      minWidth: "var(--header-height)",
    },
  },
  display: "flex",
  alignItems: "center",
  gap: spacing.md,
  padding: "0 18px",
  background: "var(--header)",
  zIndex: 6,
  "&[data-home=true]": {
    background: "transparent",
    padding: "24px 4%",
    alignSelf: "start",
  },
  "& > strong": {
    display: "inline-flex",
    alignItems: "center",
    gap: "0.3em",
    color: "var(--accent)",
  },
  "& > span": {
    color: "var(--text)",
    borderLeft: "1px solid var(--border)",
    paddingLeft: 16,
  },
});
export const topActions = css({
  marginLeft: "auto",
  display: "flex",
  alignItems: "center",
  gap: spacing.md,
  "& > button:where(:not([data-icon-button]))": {
    background: "transparent",
    border: 0,
    padding: "5px 7px",
  },
});
