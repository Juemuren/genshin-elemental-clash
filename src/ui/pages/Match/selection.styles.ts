import styled from "@emotion/styled";

export const Selection = styled.section({
  padding: "30px 32px",
  minHeight: 0,
  overflow: "clip",
  display: "grid",
  gridTemplateRows: "auto minmax(0, 1fr) auto",
  gap: "1.5rem",
  background: "radial-gradient(ellipse at top, #1b3449, var(--canvas) 78%)",
  header: { display: "grid", gap: "0.5rem" },
});
