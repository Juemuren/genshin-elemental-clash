import { radius, spacing, typography } from "./tokens";

export const textField = {
  width: "100%",
  minWidth: 0,
  boxSizing: "border-box",
  padding: spacing.sm,
  background: "var(--inset)",
  border: "1px solid var(--control-border)",
  borderRadius: radius.md,
  color: "var(--text)",
  font: "inherit",
  lineHeight: typography.lineHeight.reading,
  userSelect: "text",
} as const;
