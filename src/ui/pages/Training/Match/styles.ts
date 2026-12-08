import { keyframes } from "@emotion/react";
import styled from "@emotion/styled";

const border = "1px solid #9cb9e52b";
const surface = "#101b2e";

export const Board = styled.section({
  display: "grid",
  gridTemplateColumns: "minmax(0, 1fr) 228px",
  gridTemplateRows: "39px minmax(0, 1fr) 158px",
  background: "#0a1323",
  gap: 8,
  padding: "0 10px 10px",
  minHeight: 0,
  fontSize: 14,
  button: { padding: "5px 9px" },
});
export const ArenaHeader = styled.header({
  gridColumn: "1 / -1",
  display: "flex",
  alignItems: "center",
  gap: 14,
  padding: "0 4px",
  h1: { fontSize: 19 },
  p: { fontSize: 13 },
});
export const Pile = styled.div({
  marginLeft: "auto",
  display: "flex",
  gap: 12,
  color: "var(--muted)",
  strong: { color: "var(--gold)" },
});
export const Arena = styled.section({
  position: "relative",
  isolation: "isolate",
  border: border,
  borderRadius: 14,
  background:
    "radial-gradient(ellipse at 50% 43%, #23435a 0%, #13293d 50%, #101b2c 100%)",
  "&::before, &::after": {
    content: '""',
    pointerEvents: "none",
    position: "absolute",
    left: "50%",
    top: "48%",
    width: 218,
    aspectRatio: "1",
    transform: "translate(-50%, -50%) rotate(45deg)",
    border: "1px solid #a7ced32a",
    borderRadius: 28,
  },
  "&::after": { width: 250, borderColor: "#a7ced314" },
});
export const SeatSlot = styled.div({
  position: "absolute",
  width: "clamp(123px, 19%, 174px)",
  transform: "translateX(-50%)",
  zIndex: 1,
  "&:focus-within, &:hover": { zIndex: 4 },
});
export const Fighter = styled.section({
  position: "relative",
  display: "grid",
  alignContent: "start",
  gap: 4,
  minHeight: 87,
  border: border,
  borderRadius: 10,
  padding: "6px 8px",
  background:
    "linear-gradient(130deg, color-mix(in srgb, var(--element, #638eb5) 22%, #152237), #121e31 80%)",
  h2: { fontSize: 16 },
  img: { width: 20, height: 20 },
  '&[data-dimmed="true"]': { opacity: 0.4 },
  '&[data-dead="true"]': { filter: "grayscale(1)" },
  '&[data-active="true"]': {
    borderColor: "#68b7cf",
    boxShadow: "0 0 12px #68b7cf44",
  },
  '&[data-selected="true"]': {
    borderColor: "var(--gold)",
    boxShadow: "0 0 0 2px var(--gold)",
  },
});
export const Target = styled.button({
  position: "absolute",
  inset: 0,
  border: 0,
  background: "transparent",
  zIndex: 1,
  "&:hover": { boxShadow: "inset 0 0 0 2px var(--gold)" },
});
export const SeatLabel = styled.div({
  color: "var(--muted)",
  textAlign: "center",
  fontSize: 12,
  paddingTop: 3,
  strong: { color: "#9fe3eb" },
});
export const HealthLabel = styled.div({
  display: "flex",
  gap: 5,
  alignItems: "center",
  color: "#aae7d8",
  fontSize: 12,
});
export const HealthMeter = styled.progress({
  flex: 1,
  minWidth: 8,
  height: 5,
  border: 0,
  borderRadius: 8,
  overflow: "hidden",
  background: "var(--meter-track)",
  accentColor: "#72cbb7",
  "&::-webkit-progress-bar": { background: "var(--meter-track)" },
  "&::-webkit-progress-value": { background: "#72cbb7" },
});
export const FighterMeta = styled.div({
  display: "flex",
  flexWrap: "wrap",
  alignItems: "center",
  gap: "2px 6px",
  color: "var(--stat-text)",
  fontSize: 11,
  span: { whiteSpace: "nowrap" },
});
export const Aura = styled.span({
  display: "inline-flex",
  gap: 3,
  alignItems: "center",
  img: { width: 13, height: 13 },
});
export const Zone = styled.div({
  display: "flex",
  flexWrap: "wrap",
  gap: 4,
  alignItems: "center",
  color: "var(--muted)",
  fontSize: 12,
});
export const ZoneCard = styled.button({
  position: "relative",
  zIndex: 2,
  "&&": { padding: "1px 5px", borderRadius: 5 },
});
export const Controls = styled.section({
  position: "absolute",
  inset: "auto 20% 8px",
  zIndex: 3,
  display: "grid",
  justifyItems: "center",
  textAlign: "center",
  gap: 5,
  padding: 6,
  borderRadius: 10,
  background: "#0b1728ec",
  h2: { fontSize: 16, color: "var(--gold)" },
  p: { fontSize: 12 },
});
export const Actions = styled.div({
  display: "flex",
  justifyContent: "center",
  alignItems: "center",
  flexWrap: "wrap",
  gap: 5,
});
export const Footer = styled.footer({
  gridColumn: "1 / -1",
  display: "grid",
  gridTemplateColumns: "15% 58% 27%",
  background: surface,
  border: border,
  borderRadius: 12,
  "& > *": { minWidth: 0, padding: 9 },
  "& > * + *": { borderLeft: border },
});
export const Equipment = styled.section({
  display: "grid",
  alignContent: "start",
  gap: 8,
  h2: { fontSize: 14, color: "var(--muted)" },
});
export const HandHeading = styled.h2({
  marginRight: 8,
  fontSize: 14,
  color: "var(--muted)",
});
export const Hand = styled.div({
  position: "relative",
  height: 108,
  marginTop: 6,
  touchAction: "none",
  userSelect: "none",
});
export const HandSlot = styled.div({
  position: "absolute",
  height: "100%",
  width: 94,
  "&:hover, &:focus-within": { zIndex: 2 },
  '&[data-dragging="true"]': { zIndex: 3, opacity: 0.84 },
});
export const PlayCard = styled.button({
  background: "linear-gradient(150deg, #f6f3e8, #d8e3e7)",
  color: "#142234",
  width: "100%",
  height: "100%",
  position: "relative",
  display: "grid",
  textAlign: "left",
  alignContent: "space-between",
  padding: "6px !important",
  border: "2px solid #8a9bab",
  borderRadius: 9,
  "&:hover, &:focus-visible": { borderColor: "#dba852" },
  '&[aria-pressed="true"]': {
    background: "#fff0c6",
    transform: "translateY(-5px)",
    borderColor: "#dba852",
  },
  '&[aria-disabled="true"]': { color: "#435366" },
  strong: { lineHeight: 1.15, fontSize: 14 },
});
export const CardTop = styled.span({
  display: "flex",
  justifyContent: "space-between",
  fontSize: 11,
  fontWeight: 650,
});
export const FaceValue = styled.span({ color: "var(--suit-color, inherit)" });
export const CardSymbol = styled.span({
  fontSize: 30,
  lineHeight: 1,
  textAlign: "center",
  color: "var(--suit-color, inherit)",
});
export const PickIndex = styled.span({
  position: "absolute",
  inset: "auto 4px 4px auto",
  borderRadius: "50%",
  width: 20,
  height: 20,
  display: "grid",
  placeItems: "center",
  background: "var(--selection)",
  color: "var(--white)",
});
export const Sidebar = styled.aside({
  display: "flex",
  flexDirection: "column",
  minHeight: 0,
  border: border,
  borderRadius: 12,
  background: surface,
  padding: 9,
  gap: 9,
  p: { fontSize: 13 },
});
export const Tabs = styled.div({
  display: "flex",
  flexWrap: "wrap",
  gap: 4,
  'button[aria-pressed="true"]': {
    color: "var(--gold)",
    borderColor: "var(--gold)",
  },
});
export const Log = styled.div({
  flex: 1,
  minHeight: 0,
  overflow: "hidden",
  color: "var(--muted)",
  fontSize: 12,
  lineHeight: 1.4,
  "& > div": { padding: "4px 0", borderBottom: border },
  small: { display: "block", color: "#92c8d7" },
});
export const Leave = styled.button({ marginTop: "auto", alignSelf: "start" });
export const LeaveConfirm = styled.div({
  marginTop: "auto",
  borderTop: border,
  paddingTop: 6,
});
const arrive = keyframes({ from: { opacity: 0 }, to: { opacity: 1 } });
export const Center = styled.div({
  position: "absolute",
  inset: "28% 21% 26%",
  display: "grid",
  alignContent: "center",
  justifyItems: "center",
  textAlign: "center",
  gap: 8,
  pointerEvents: "none",
});
export const Broadcast = styled.div({
  border: border,
  borderRadius: 8,
  padding: "6px 14px",
  color: "#fff1cd",
  background: "#101b2bd9",
  "@media (prefers-reduced-motion: no-preference)": {
    animation: `${arrive} 200ms ease-out`,
  },
});
export const CenterCards = styled.div({
  display: "flex",
  gap: 5,
  "& > div": { width: 70, height: 78 },
});
export const Inspector = styled.section({
  position: "absolute",
  zIndex: 5,
  inset: "auto 21% 26%",
  maxHeight: "65%",
  overflow: "auto",
  overscrollBehavior: "contain",
  pointerEvents: "none",
  '&[data-pinned="true"]': { pointerEvents: "auto" },
  background: "#182946",
  border: "1px solid #88aecb",
  borderRadius: 8,
  padding: 8,
  fontSize: 13,
  boxShadow: "0 6px 20px #0008",
  p: { color: "var(--text)", whiteSpace: "pre-line" },
});
export const Result = styled.section({
  pointerEvents: "auto",
  zIndex: 3,
  padding: "12px 24px",
  background: surface,
  border: border,
  borderRadius: 12,
  h2: { color: "var(--gold)", fontSize: 32 },
  p: { marginBottom: 6 },
});
export const Skills = styled.div({
  display: "flex",
  flexWrap: "wrap",
  gap: 4,
  marginTop: 4,
  position: "relative",
  zIndex: 2,
  'button[aria-pressed="true"]': {
    borderColor: "var(--gold)",
    color: "var(--gold)",
  },
});

export const DisplayCard = styled.div({
  padding: 4,
  display: "grid",
  alignContent: "space-between",
  borderRadius: 6,
  background: "#e7e8dd",
  color: "#142234",
  fontSize: 11,
});
