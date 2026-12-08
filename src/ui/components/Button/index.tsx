import { css } from "@emotion/react";
import styled from "@emotion/styled";
import { typography } from "../../styles/tokens";

const primary = css({
  background: "var(--accent)",
  color: "var(--text-inverse)",
  borderColor: "var(--accent)",
  fontWeight: typography.weight.semibold,
});

export const Button = styled.button<{ variant?: "primary" }>(
  ({ variant }) => variant === "primary" && primary,
);
