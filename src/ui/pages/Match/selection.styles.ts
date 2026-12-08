import styled from "@emotion/styled";
import { panel, panelScrollbar } from "../../styles/mixins";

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

export const SelectionLayout = styled.div({
  display: "grid",
  alignItems: "start",
  gridTemplateRows: "minmax(0, 1fr)",
  gridTemplateColumns: "minmax(0, 1fr) minmax(225px, 290px)",
  gap: "1.5rem",
});

export const Choices = styled.div({
  maxHeight: "100%",
  display: "flex",
  flexDirection: "column",
});

export const SelectionCards = styled.div({
  display: "grid",
  gridTemplateColumns: "repeat(auto-fit, minmax(135px, 1fr))",
  gap: "0.65rem",
  overflowY: "auto",
  overscrollBehavior: "contain",
  padding: 4,
  button: { minHeight: 76, textAlign: "left" },
  'button[aria-pressed="true"]': {
    borderColor: "var(--gold)",
    background: "var(--selection)",
  },
});

export const Deputy = styled.label({
  display: "flex",
  flexShrink: 0,
  alignItems: "center",
  gap: "0.75rem",
  marginTop: "1rem",
  select: {
    font: "inherit",
    color: "var(--text)",
    background: "var(--button)",
    border: "1px solid var(--button-border)",
    borderRadius: 6,
    padding: "0.5rem",
  },
});

export const SelectionDetail = styled.aside(panel, {
  display: "flex",
  flexDirection: "column",
  maxHeight: "100%",
  gap: "1rem",
  "> :not([data-skills])": { flexShrink: 0 },
});

export const Skills = styled.div(panelScrollbar, {
  minHeight: 0,
  overflowY: "auto",
  overscrollBehavior: "contain",
});
