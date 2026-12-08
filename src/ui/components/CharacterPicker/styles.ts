import styled from "@emotion/styled";
import { panel, panelScrollbar } from "../../styles/mixins";

export const Picker = styled.div({
  minHeight: 0,
  display: "grid",
  gridTemplateColumns: "minmax(0, 1fr) minmax(125px, 30%)",
  gridTemplateRows: "minmax(0, 1fr)",
  gap: "0.75rem",
});

export const Choices = styled.div({
  minHeight: 0,
  display: "flex",
  flexDirection: "column",
  gap: "0.75rem",
});

export const Cards = styled.section(panelScrollbar, {
  display: "grid",
  gridTemplateColumns: "repeat(auto-fill, minmax(min(100%, 122px), 1fr))",
  alignContent: "start",
  gap: "0.65rem",
  overflowY: "auto",
  overscrollBehavior: "contain",
  padding: 4,
});

export const Card = styled.button({
  minHeight: 90,
  padding: "0.55rem",
  display: "grid",
  alignContent: "start",
  justifyItems: "start",
  textAlign: "left",
  gap: 4,
  background:
    "linear-gradient(155deg, var(--element), var(--character-shade) 76%)",
  img: { width: 20, height: 20, pointerEvents: "none" },
  span: { fontSize: "0.73rem", color: "var(--muted)" },
  "&[draggable=true]": { cursor: "grab" },
  "&[draggable=true]:active": { cursor: "grabbing" },
  "&[data-assigned=true]": { opacity: 0.65 },
  "&[aria-pressed=true]": {
    borderColor: "var(--gold)",
    boxShadow: "inset 0 0 0 1px var(--gold)",
  },
});

export const Detail = styled.aside(panel, {
  minHeight: 0,
  alignSelf: "start",
  maxHeight: "100%",
  display: "flex",
  flexDirection: "column",
  gap: "0.75rem",
  borderTopColor: "var(--gold)",
  "> button": { flexShrink: 0 },
  "@media (max-width: 520px)": { padding: "0.55rem" },
});

export const DetailTitle = styled.div({
  display: "grid",
  flexShrink: 0,
  justifyItems: "start",
  gap: 4,
  img: { width: 24, height: 24 },
  strong: { fontSize: "1.15rem" },
  span: { color: "var(--muted)", fontSize: "0.85rem" },
});

export const Skills = styled.div(panelScrollbar, {
  minHeight: 0,
  overflowY: "auto",
  overscrollBehavior: "contain",
});

export const Assignment = styled.div({
  flexShrink: 0,
  display: "grid",
  gap: "0.5rem",
  justifyItems: "center",
  paddingBlock: "0.7rem",
  borderTop: "1px solid var(--line)",
  p: { fontSize: "0.85rem", textAlign: "center" },
});

export const Slots = styled.div({
  display: "grid",
  gridTemplateColumns: "repeat(2, minmax(155px, 1fr))",
  gap: "0.65rem",
});

export const Slot = styled.div({ position: "relative" });

export const DropTarget = styled.button({
  width: "100%",
  minHeight: 132,
  display: "grid",
  placeContent: "center",
  justifyItems: "center",
  gap: "0.25rem",
  padding: "0.5rem",
  border: "1px dashed var(--button-border)",
  background: "var(--meter-track)",
  color: "var(--muted)",
  img: { width: 18, height: 18, pointerEvents: "none" },
  span: { fontSize: "0.75rem" },
  "&[data-filled=true]": {
    color: "var(--text)",
    border: "1px solid var(--gold)",
    background: "var(--selection)",
    cursor: "grab",
    "> strong:first-of-type": { color: "var(--gold)" },
  },
});

export const Remove = styled.button({
  position: "absolute",
  top: 5,
  right: 5,
  padding: "0.13rem 0.42rem",
});
