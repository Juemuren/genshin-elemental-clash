import styled from "@emotion/styled";
import { motion } from "motion/react";
import { breakpoints } from "../../../styles/breakpoints";
import { panel } from "../../../styles/mixins";

export const Board = styled(motion.section)({
  display: "grid",
  gridTemplateColumns: "minmax(0, 1fr) 280px",
  gap: "1rem",
  [`@media (max-width: ${breakpoints.board}px)`]: {
    gridTemplateColumns: "1fr",
  },
});

export const Arena = styled.section({
  display: "grid",
  alignContent: "start",
  gap: "1rem",
  minWidth: 0,
});

export const ArenaHeader = styled.div({
  display: "flex",
  justifyContent: "space-between",
  alignItems: "baseline",
  gap: "0.6rem",
  h1: {
    fontSize: "clamp(1.55rem, 3vw, 2.2rem)",
  },
  p: {
    marginTop: "0.25rem",
  },
});

export const Pile = styled.div({
  display: "flex",
  gap: "0.7rem",
  color: "var(--muted)",
  fontSize: "0.9rem",
  whiteSpace: "nowrap",
  strong: {
    color: "var(--gold)",
  },
  [`@media (max-width: ${breakpoints.compact}px)`]: {
    flexDirection: "column",
    gap: "0.1rem",
  },
});

export const Fighters = styled.div({
  display: "grid",
  gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 200px), 1fr))",
  gap: "0.8rem",
});

export const Fighter = styled.section(panel, {
  display: "grid",
  gap: "0.65rem",
  background:
    "linear-gradient(125deg, var(--element, var(--line)), var(--panel) 72%)",
});

export const HealthLabel = styled.div({
  display: "flex",
  justifyContent: "space-between",
  alignItems: "baseline",
  gap: "0.6rem",
  color: "var(--white)",
  fontSize: "0.9rem",
});

export const HealthMeter = styled.progress({
  width: "100%",
  height: "8px",
  border: 0,
  borderRadius: "8px",
  overflow: "hidden",
  background: "var(--meter-track)",
  accentColor: "var(--gold)",
  "&::-webkit-progress-bar": {
    background: "var(--meter-track)",
  },
  "&::-webkit-progress-value": {
    background: "var(--gold)",
  },
  "&::-moz-progress-bar": {
    background: "var(--gold)",
  },
});

export const FighterMeta = styled.div({
  display: "flex",
  flexWrap: "wrap",
  gap: "0.45rem 0.7rem",
  color: "var(--stat-text)",
  fontSize: "0.88rem",
});

export const Aura = styled.span({
  display: "inline-flex",
  gap: "0.25rem",
  alignItems: "center",
  img: {
    width: "1rem",
    height: "1rem",
  },
});

export const FighterPile = styled.details({
  border: "1px solid var(--line)",
  borderRadius: "0.4rem",
  padding: "0.4rem 0.55rem",
  fontSize: "0.85rem",
  summary: {
    cursor: "pointer",
  },
  "& > div, & > p": {
    marginTop: "0.45rem",
  },
  ul: {
    display: "grid",
    gap: "0.4rem",
    listStyle: "none",
    padding: 0,
  },
  small: {
    display: "block",
    whiteSpace: "pre-line",
  },
});

export const Controls = styled.section(panel, {
  display: "grid",
  justifyItems: "start",
  gap: "0.65rem",
});

export const Actions = styled.div({
  display: "flex",
  flexWrap: "wrap",
  gap: "0.4rem",
});

export const HandHeading = styled.h2({
  marginBottom: "0.6rem",
});

export const Hand = styled.div({
  display: "grid",
  gridTemplateColumns: "repeat(auto-fill, minmax(132px, 1fr))",
  gap: "0.55rem",
  alignItems: "stretch",
  [`@media (max-width: ${breakpoints.compact}px)`]: {
    gridTemplateColumns: "repeat(auto-fill, minmax(115px, 1fr))",
  },
});

export const PlayCard = styled.button({
  background: "var(--card)",
  color: "var(--card-text)",
  position: "relative",
  minHeight: "157px",
  display: "grid",
  textAlign: "left",
  gap: "0.32rem",
  alignContent: "start",
  padding: "0.7rem",
  border: "2px solid transparent",
  '&:hover:not(:disabled), &[aria-pressed="true"]': {
    borderColor: "var(--card-border)",
  },
  '&[aria-pressed="true"]': {
    background: "var(--card-selected)",
  },
  small: {
    lineHeight: 1.4,
    fontSize: "0.8rem",
    whiteSpace: "pre-line",
  },
});

export const CardTop = styled.span({
  display: "flex",
  justifyContent: "space-between",
  fontSize: "0.82rem",
  fontWeight: 650,
});

export const FaceValue = styled.span({
  color: "var(--suit-color, inherit)",
});

export const CardSymbol = styled.span({
  fontSize: "1.7rem",
  lineHeight: 1,
  color: "var(--suit-color, inherit)",
});

export const PickIndex = styled.span({
  position: "absolute",
  inset: "auto 0.4rem 0.4rem auto",
  borderRadius: "50%",
  width: "1.4rem",
  height: "1.4rem",
  display: "grid",
  placeItems: "center",
  background: "var(--selection)",
  color: "var(--white)",
});

export const Sidebar = styled.aside({
  display: "grid",
  gap: "0.7rem",
  alignContent: "start",
});

export const SidebarPanel = styled.section(panel, {
  h2: {
    marginBottom: "0.7rem",
  },
});

export const Log = styled.div({
  height: "200px",
  overflow: "auto",
  color: "var(--muted)",
  fontSize: "0.9rem",
  lineHeight: 1.5,
  div: {
    padding: "0.3rem 0",
    borderBottom: "1px solid var(--line)",
  },
});

export const Leave = styled.button({
  justifySelf: "start",
});

export const LeaveConfirm = styled.div(panel, {
  p: {
    marginBottom: "0.6rem",
  },
});
