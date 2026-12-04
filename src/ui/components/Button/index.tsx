import { css } from "@emotion/react";
import styled from "@emotion/styled";

const primary = css({
  background: "var(--gold)",
  color: "var(--primary-text)",
  borderColor: "var(--gold)",
  fontWeight: "650",
});

export const Button = styled.button<{ variant?: "primary" }>(
  ({ variant }) => variant === "primary" && primary,
);
