import styled from "@emotion/styled";
import { panel } from "../../styles/mixins";

export const Modes = styled.nav({
  display: "flex",
  flexWrap: "wrap",
  gap: "0.55rem",
  marginBottom: "1.25rem",
  button: { minHeight: "2.75rem", paddingInline: "0.9rem" },
  'button[aria-pressed="true"]': {
    borderColor: "var(--gold)",
    color: "var(--gold)",
    background: "var(--selection)",
  },
});

export const Setup = styled.section(panel, {
  maxWidth: "720px",
  display: "grid",
  gap: "1rem",
  h1: { margin: 0 },
  p: { margin: 0, color: "var(--muted)" },
});

export const Fields = styled.div({
  display: "grid",
  gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 210px), 1fr))",
  gap: "1rem",
  label: { display: "grid", gap: "0.4rem" },
  select: {
    width: "100%",
    background: "var(--button)",
    color: "var(--text)",
    border: "1px solid var(--button-border)",
    padding: "0.55rem",
    borderRadius: "0.4rem",
    font: "inherit",
  },
});
