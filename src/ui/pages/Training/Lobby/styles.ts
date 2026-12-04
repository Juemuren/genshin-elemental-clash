import styled from "@emotion/styled";
import { motion } from "motion/react";
import { breakpoints } from "../../../styles/breakpoints";
import { panel } from "../../../styles/mixins";

export const Lobby = styled(motion.section)({
  display: "grid",
  gridTemplateColumns: "minmax(0, 1fr) minmax(240px, 310px)",
  gap: "1.2rem",
  alignItems: "start",
  [`@media (max-width: ${breakpoints.compact}px)`]: {
    gridTemplateColumns: "1fr",
  },
});

export const LobbyMain = styled.div({
  padding: "2rem 0",
  p: {
    marginTop: "0.8rem",
  },
  [`@media (max-width: ${breakpoints.compact}px)`]: {
    padding: "0.4rem 0",
  },
});

export const CharacterGrid = styled.section({
  display: "grid",
  gridTemplateColumns: "repeat(auto-fit, minmax(108px, 1fr))",
  gap: "0.65rem",
  marginTop: "1.7rem",
});

export const Character = styled.button({
  minHeight: "158px",
  display: "grid",
  justifyItems: "start",
  alignContent: "end",
  gap: "0.45rem",
  background:
    "linear-gradient(155deg, var(--element), var(--character-shade) 73%)",
  strong: {
    fontSize: "1.2rem",
  },
  span: {
    color: "var(--muted)",
    fontSize: "0.82rem",
  },
  '&[aria-pressed="true"]': {
    borderColor: "var(--gold)",
    boxShadow: "inset 0 0 0 1px var(--gold)",
  },
  [`@media (max-width: ${breakpoints.compact}px)`]: {
    minHeight: "110px",
  },
});

export const CharacterDetail = styled.aside(panel, {
  display: "grid",
  gap: "1rem",
  borderTopColor: "var(--gold)",
});
