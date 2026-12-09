import { css } from "@emotion/react";
import styled from "@emotion/styled";
import { typography } from "../../styles/tokens";

const primary = css({
  background: "var(--accent)",
  color: "var(--text-inverse)",
  borderColor: "var(--accent)",
  fontWeight: typography.weight.semibold,
});

const danger = css({
  background: "var(--danger-surface)",
  color: "var(--danger)",
  borderColor: "var(--danger-border)",
  "&:hover:not(:disabled)": {
    background: "var(--danger-hover)",
    borderColor: "var(--danger-border)",
  },
});

export const Button = styled.button<{ variant?: "primary" | "danger" }>(
  ({ variant }) => variant && { primary, danger }[variant],
);
