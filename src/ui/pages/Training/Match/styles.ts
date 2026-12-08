import { keyframes } from "@emotion/react";
import styled from "@emotion/styled";

export const Board = styled.section({
  display: "grid",
  gridTemplateColumns: "minmax(0, 1fr) 228px",
  gridTemplateRows: "minmax(0, 1fr) 174px",
  position: "relative",
  background:
    "radial-gradient(ellipse at 42% 38%, #233f53 0%, #142a3c 45%, #0c1828 85%)",
  gap: 8,
  padding: "0 10px 10px",
  minHeight: 0,
  fontSize: 14,
  button: { padding: "5px 9px" },
});
export const Arena = styled.section({
  position: "relative",
  isolation: "isolate",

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
  width: 94,
  transform: "translateX(-50%)",
  zIndex: 1,
  "&:focus-within, &:hover": { zIndex: 4 },
});
export const FighterPosition = styled.div({
  position: "relative",
  width: 94,
  '&[data-focused="true"]': { width: 110 },
});
export const Fighter = styled.section({
  position: "relative",
  display: "grid",
  gridTemplateRows: "1fr auto",
  aspectRatio: "7 / 9",
  padding: "7px 5px",
  borderRadius: 8,
  isolation: "isolate",
  background:
    "linear-gradient(155deg, color-mix(in srgb, var(--element, #325f81) 62%, #192943), #111d2d 88%)",
  boxShadow: "0 4px 12px #080f1a80",
  '&[data-hidden="true"]::before': {
    content: '"◇"',
    position: "absolute",
    top: "14%",
    left: 0,
    right: 0,
    textAlign: "center",
    fontSize: 43,
    color: "#a6c5e02a",
    pointerEvents: "none",
    zIndex: -1,
  },
  '&[data-dimmed="true"]': { opacity: 0.4 },
  '&[data-dead="true"]': { filter: "grayscale(1)", opacity: 0.65 },
  '&[data-active="true"]': {
    boxShadow: "0 0 0 1px #79d2da, 0 0 16px #6cd4db40",
  },
  '&[data-selected="true"]': {
    boxShadow: "0 0 0 2px var(--gold), 0 0 16px #e3ba5066",
  },
});
export const FighterMark = styled.div({
  position: "absolute",
  inset: "8px 0 auto",
  display: "grid",
  justifyItems: "center",
  opacity: 0.19,
  zIndex: -1,
  img: { width: 60, height: 60 },
});
export const FighterName = styled.div({
  display: "grid",
  alignContent: "start",
  justifyItems: "center",
  textAlign: "center",
  h2: { fontSize: 14, lineHeight: 1.15 },
  span: { fontSize: 11, color: "var(--muted)" },
});
export const Target = styled.button({
  position: "absolute",
  inset: 0,
  border: 0,
  background: "transparent",
  zIndex: 1,
  "&:hover": { boxShadow: "inset 0 0 0 2px var(--gold)" },
});
export const FighterExtras = styled.div({
  display: "flex",
  alignItems: "center",
  flexDirection: "column",
  gap: 2,
  whiteSpace: "nowrap",
  '[data-focused="true"] &': {
    position: "absolute",
    inset: "auto 0 0 auto",
    transform: "translateX(calc(100% + 7px))",
    alignItems: "flex-start",
  },
});
export const SeatLabel = styled.div({
  color: "var(--muted)",
  display: "flex",
  alignItems: "center",
  gap: 4,
  fontSize: 11,
  b: { color: "#cbe0e8", fontVariantNumeric: "tabular-nums" },
});
export const Phase = styled.span({
  color: "#92dae0",
  lineHeight: 1.2,
  fontSize: 11,
  position: "absolute",
  left: "calc(100% + 6px)",
  top: 4,
  '[data-right-edge="true"] &': { left: "auto", right: "calc(100% + 6px)" },
  '[data-focused="true"] &': { position: "static" },
});
export const PointRows = styled.div({ display: "grid", gap: 4 });
export const Points = styled.div({
  display: "flex",
  justifyContent: "center",
  alignItems: "center",
  gap: 2,
  fontSize: 10,
  color: "#f5f8ff",
  img: { width: 8, height: 12 },
  'img[data-filled="false"]': { opacity: 0.23 },
  '&[data-point="HP"] img[data-filled="true"]': {
    filter: "drop-shadow(0 0 2px #6df3a8)",
  },
  '&[data-point="AP"] img[data-filled="true"]': {
    filter: "drop-shadow(0 0 2px #7acaff)",
  },
  '&[data-point="SP"] img[data-filled="true"]': {
    filter: "drop-shadow(0 0 2px #e3acff)",
  },
});
export const Badges = styled.button({
  display: "flex",
  alignItems: "center",
  whiteSpace: "nowrap",
  gap: 5,
  color: "var(--muted)",
  fontSize: 10,
  "&&": { border: 0, background: "transparent", padding: "0 2px" },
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
  textShadow: "0 1px 4px #070f1c",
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
  gridTemplateColumns: "158px minmax(0, 1fr) 265px",
  gap: 20,
  alignItems: "end",
  padding: "0 10px 6px",
});
export const Equipment = styled.section({
  position: "relative",
  alignSelf: "end",
  minWidth: 0,
});
export const Surrender = styled.div({
  position: "absolute",
  inset: "auto auto calc(100% + 5px) 0",
  display: "flex",
  whiteSpace: "nowrap",
  gap: 3,
  button: {
    color: "#dbbdb0",
    border: 0,
    background: "transparent",
    fontSize: 12,
  },
});
export const EquipmentSlots = styled.div({ display: "grid", gap: 3 });
export const EmptySlot = styled.div({
  height: 25,
  padding: "3px 8px",
  borderRadius: 4,
  color: "#7995a7",
  background: "#080f1988",
  boxShadow: "inset 0 1px 3px #000a",
});
export const FilledSlot = styled.button({
  display: "grid",
  gridTemplateColumns: "16px minmax(0, 1fr) auto",
  height: 25,
  alignItems: "center",
  gap: 5,
  textAlign: "left",
  color: "#152131",
  background: "linear-gradient(100deg, #cbdedb, #e4e4d6)",
  fontSize: 12,
  "&&": { border: 0, borderRadius: 4, padding: "2px 7px" },
  strong: {
    overflow: "hidden",
    textOverflow: "ellipsis",
    whiteSpace: "nowrap",
  },
});
export const HandArea = styled.section({ minWidth: 0 });
export const Judgments = styled.div({
  display: "flex",
  alignItems: "center",
  gap: 7,
  minHeight: 19,
  color: "var(--muted)",
  fontSize: 12,
});
export const LocalFighter = styled.div({
  display: "grid",
  gridTemplateColumns: "110px minmax(0, 1fr)",
  alignItems: "end",
  gap: 7,
});
export const Hand = styled.div({
  position: "relative",
  height: 127,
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
  padding: "12px 8px 6px 12px",
  gap: 9,
  p: { fontSize: 13 },
  h2: { fontSize: 17, marginBottom: 7 },
});
export const Tabs = styled.div({
  display: "flex",
  flexWrap: "wrap",
  gap: 4,
  button: { background: "transparent", border: 0, borderRadius: 0 },
  'button[aria-pressed="true"]': {
    color: "var(--gold)",
    boxShadow: "inset 0 -1px var(--gold)",
  },
});
export const Log = styled.div({
  flex: 1,
  minHeight: 0,
  overflow: "auto",
  overscrollBehavior: "contain",
  scrollbarWidth: "thin",
  color: "var(--muted)",
  fontSize: 12,
  lineHeight: 1.4,
  "& > div": { padding: "4px 0" },
  small: { display: "block", color: "#92c8d7" },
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
  padding: "6px 14px",
  color: "#fff1cd",
  textShadow: "0 1px 4px #000",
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
  zIndex: 8,
  visibility: "hidden",
  width: 265,
  maxHeight: 240,
  overflow: "auto",
  overscrollBehavior: "contain",
  pointerEvents: "none",
  '&[data-pinned="true"]': { pointerEvents: "auto" },
  background: "#182946",
  borderRadius: 6,
  padding: 8,
  fontSize: 13,
  boxShadow: "0 6px 20px #0008",
  p: { color: "var(--text)", whiteSpace: "pre-line" },
});
export const Result = styled.section({
  zIndex: 3,
  padding: "12px 24px",
  textShadow: "0 1px 8px #09101e",
  h2: { color: "var(--gold)", fontSize: 32 },
  p: { marginBottom: 6 },
});
export const Skills = styled.div({
  alignSelf: "start",
  display: "flex",
  alignContent: "start",
  flexWrap: "wrap",
  gap: 4,
  overflow: "auto",
  overscrollBehavior: "contain",
  scrollbarWidth: "thin",
  height: 91,
  padding: "3px 0",
  button: { background: "#0d1a2a80", border: 0, fontSize: 12 },
  'button[aria-disabled="true"]': { color: "var(--muted)" },
  'button[aria-pressed="true"]': {
    background: "#524538",
    color: "var(--gold)",
  },
});
export const HelpLayer = styled.div({
  position: "absolute",
  inset: 0,
  zIndex: 9,
  overflow: "hidden",
  display: "grid",
  placeItems: "center",
});
export const Spotlight = styled.div({
  position: "absolute",
  boxShadow: "0 0 0 200vmax #070d18d4, 0 0 0 2px #f0c77a",
  borderRadius: 5,
  pointerEvents: "none",
});
export const HelpSheet = styled.section({
  position: "relative",
  maxWidth: 410,
  padding: 18,
  borderRadius: 10,
  background: "#152238",
  boxShadow: "0 8px 30px #0009",
  display: "grid",
  gap: 9,
  h2: { color: "var(--gold)" },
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
