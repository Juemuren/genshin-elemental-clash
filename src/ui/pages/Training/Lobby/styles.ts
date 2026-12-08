import styled from "@emotion/styled";
import { motion } from "motion/react";
import { panel } from "../../../styles/mixins";

export const Lobby = styled(motion.section)({
  display: "grid",
  gridTemplateColumns: "minmax(0, 1fr) minmax(240px, 310px)",
  gap: "1.2rem",
  alignItems: "start",
});

export const LobbyMain = styled.div({
  padding: "0.75rem 0",
  p: {
    marginTop: "0.8rem",
  },
});

export const CharacterGrid = styled.section({
  display: "grid",
  gridTemplateColumns: "repeat(7, minmax(0, 1fr))",
  gap: "0.65rem",
  marginTop: "1rem",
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
  display: "grid",
  gap: "1rem",
  borderTopColor: "var(--gold)",
});
