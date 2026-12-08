import styled from "@emotion/styled";
import { motion } from "motion/react";
import { panel, panelScrollbar } from "../../styles/mixins";

export const Setup = styled(motion.section)({
  display: "grid",
  gridTemplateColumns: "minmax(0, 1fr) minmax(240px, 310px)",
  gridTemplateRows: "minmax(0, 1fr)",
  gap: "1.2rem",
  alignItems: "start",
});

export const CharacterGrid = styled.section({
  display: "grid",
  gridTemplateColumns: "repeat(7, minmax(0, 1fr))",
  gap: "0.65rem",
  maxHeight: "100%",
  overflowY: "auto",
  overscrollBehavior: "contain",
  padding: 4,
});

export const Character = styled.button({
  minHeight: "62px",
  padding: "4px 7px",
  img: { width: 17, height: 17 },
  display: "grid",
  justifyItems: "start",
  alignContent: "end",
  gap: "0.13rem",
  background:
    "linear-gradient(155deg, var(--element), var(--character-shade) 73%)",
  strong: {
    fontSize: "0.94rem",
  },
  span: {
    color: "var(--muted)",
    fontSize: "0.68rem",
  },
  '&[aria-pressed="true"]': {
    borderColor: "var(--gold)",
    boxShadow: "inset 0 0 0 1px var(--gold)",
  },
});

export const CharacterDetail = styled.aside(panel, {
  display: "flex",
  flexDirection: "column",
  maxHeight: "100%",
  gap: "1rem",
  borderTopColor: "var(--gold)",
  "> :not([data-skills])": { flexShrink: 0 },
  "[data-occupant]": { minHeight: "auto", padding: "0.6rem", gap: 4 },
});

export const Skills = styled.div(panelScrollbar, {
  minHeight: 0,
  overflowY: "auto",
  overscrollBehavior: "contain",
});
