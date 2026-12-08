import styled from "@emotion/styled";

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

export const Setup = styled.section({
  maxWidth: "720px",
  display: "grid",
  gap: "1rem",
});

export const ModeHeading = styled.div({
  display: "flex",
  alignItems: "center",
  gap: "0.75rem",
  marginBottom: "1rem",
});

export const RulesButton = styled.button({
  width: 40,
  height: 40,
  padding: 0,
  borderRadius: "50%",
  color: "var(--gold)",
  fontWeight: 700,
});

export const RulesDialog = styled.dialog({
  width: "min(680px, calc(100vw - 2rem))",
  maxHeight: "min(560px, 85dvh)",
  padding: 0,
  overflow: "hidden",
  color: "var(--text)",
  background: "var(--panel)",
  border: "1px solid var(--line)",
  borderRadius: 12,
  "&[open]": { display: "flex", flexDirection: "column" },
  "&::backdrop": { background: "#070c15bb" },
});

export const RulesHeader = styled.header({
  display: "flex",
  justifyContent: "space-between",
  alignItems: "center",
  gap: "1rem",
  padding: "0.75rem 1.25rem",
  borderBottom: "1px solid var(--line)",
});

export const RulesBody = styled.div({
  overflowY: "auto",
  overscrollBehavior: "contain",
  padding: "0 1.25rem 1.25rem",
  h3: { margin: "1.15rem 0 0.5rem", color: "var(--gold)" },
  "p + p": { marginTop: "0.5rem" },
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
