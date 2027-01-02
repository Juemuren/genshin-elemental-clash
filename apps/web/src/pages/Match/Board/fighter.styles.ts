import styled from "@emotion/styled";
import { stageSize, stageTouchSize } from "../../../shared/styles/mixins";
import {
  cardLayers,
  radius,
  spacing,
  typography,
} from "../../../shared/styles/tokens";
import symbols from "../../../shared/symbols.json";
import { seatWidth } from "../layout";

export const Speech = styled.div({
  position: "absolute",
  top: "calc(100% + 8px)",
  left: 0,
  width: "max-content",
  maxWidth: 150,
  padding: "7px 10px",
  borderRadius: radius.lg,
  background: "var(--panel)",
  boxShadow: "0 2px 10px var(--shadow-soft)",
  pointerEvents: "none",
  zIndex: cardLayers.raised,
  fontSize: stageSize({ base: 14, limit: 20 }),
  lineHeight: 1.4,
  overflowWrap: "anywhere",
  '[data-tight="true"] &': {
    maxWidth: 69,
    paddingInline: 6,
  },
  "&::before": {
    content: '""',
    position: "absolute",
    left: "calc(50% - 5px)",
    top: -5,
    width: 10,
    height: 10,
    background: "inherit",
    transform: "rotate(45deg)",
  },
  '[data-side="left"] &': {
    inset: "32px auto auto calc(100% + 8px)",
    "&::before": { inset: "11px auto auto -5px" },
  },
  '[data-side="right"] &': {
    inset: "32px calc(100% + 8px) auto auto",
    "&::before": { inset: "11px -5px auto auto" },
  },
  "& span": {
    display: "-webkit-box",
    WebkitBoxOrient: "vertical",
    WebkitLineClamp: 3,
    overflow: "hidden",
  },
});

export const FighterPosition = styled.div({
  position: "relative",
  width: seatWidth,
  '&[data-focused="true"]': { display: "contents" },
});
export const Fighter = styled.section({
  position: "relative",
  display: "grid",
  gridTemplateRows: "1fr auto",
  '[data-focused="true"] > &': { gridArea: "card" },
  aspectRatio: "7 / 9",
  "[data-seat] &": {
    aspectRatio: "auto",
    padding: "3px 5px 6px",
    gridTemplateColumns: "10px minmax(0,1fr) 10px",
    gridTemplateRows: "18px minmax(47px,auto) auto",
    gridTemplateAreas: '"header header header" "hp identity ap" "hp gear ap"',
    columnGap: spacing.xs,
    rowGap: 2,
    "& [data-point]:not([data-point=SP])": {
      flexDirection: "column-reverse",
      justifyContent: "flex-start",
      gap: 3,
    },
    "& [data-point=HP]": { gridArea: "hp" },
    "& [data-point=AP]": { gridArea: "ap" },
    "& [data-point] span": {
      writingMode: "vertical-rl",
      transform: "rotate(180deg)",
      whiteSpace: "nowrap",
    },
  },
  padding: "7px 5px",
  borderRadius: radius.lg,
  isolation: "isolate",
  background:
    "linear-gradient(155deg, color-mix(in srgb, var(--element) 22%, var(--panel)), var(--character-shade) 88%)",
  boxShadow: "0 4px 12px var(--shadow-soft)",
  '&[data-hidden="true"]::before': {
    content: JSON.stringify(symbols.diamond),
    position: "absolute",
    top: "14%",
    left: 0,
    right: 0,
    textAlign: "center",
    fontSize: 43,
    color: "var(--character-mark)",
    pointerEvents: "none",
    zIndex: cardLayers.decoration,
  },
  '&[data-dimmed="true"]': { opacity: 0.4 },
  '&[data-dead="true"]': { filter: "grayscale(1)", opacity: 0.65 },
  '&[data-active="true"]': {
    boxShadow: "0 0 0 1px var(--accent-secondary), 0 0 16px var(--target-glow)",
  },
  '&[data-selected="true"]': {
    boxShadow: "0 0 0 2px var(--accent), 0 0 16px var(--selection-glow)",
  },
});

export const SeatHeader = styled.div({
  gridArea: "header",
  display: "flex",
  alignItems: "center",
  justifyContent: "space-between",
  fontSize: typography.size.tiny,
  color: "var(--text-muted)",
  fontVariantNumeric: typography.numeric,
  "& [data-point]": {
    color: "var(--accent)",
    fontSize: typography.size.caption,
    fontWeight: 700,
  },
});
export const CharacterArea = styled.div({
  position: "absolute",
  inset: 0,
  zIndex: cardLayers.target,
});
export const Identity = styled.div({
  display: "contents",
  "[data-seat] &": {
    display: "grid",
    gridArea: "identity",
    position: "relative",
    alignContent: "center",
    justifyItems: "center",
    textAlign: "center",
    "& h2": {
      fontSize: stageSize({ base: 11, limit: 17 }),
      lineHeight: 1.1,
      overflowWrap: "anywhere",
    },
  },
});
export const FighterMark = styled.div({
  "[data-seat] &": { position: "static", opacity: 1, display: "grid" },
  position: "absolute",
  inset: "8px 0 auto",
  display: "grid",
  justifyItems: "center",
  opacity: 0.19,
  zIndex: cardLayers.decoration,
});
export const FighterName = styled.div({
  display: "grid",
  alignContent: "start",
  justifyItems: "center",
  textAlign: "center",
  h2: {
    fontSize: typography.size.compact,
    lineHeight: typography.lineHeight.compact,
  },
  span: { fontSize: typography.size.tiny, color: "var(--text-muted)" },
});
export const GeneralNames = styled.div({
  "[data-seat] &": { width: "100%", "& > div": { paddingInline: 2 } },
  display: "grid",
  gridTemplateColumns: "repeat(2,minmax(0,1fr))",
  textAlign: "center",
  "& > div + div": { borderLeft: "1px solid var(--card-border)" },
  small: { fontSize: typography.size.micro, color: "var(--text-muted)" },
  h2: {
    fontSize: typography.size.caption,
    lineHeight: 1.15,
    overflowWrap: "anywhere",
  },
});
export const GeneralAreas = styled.span({
  position: "absolute",
  inset: 0,
  display: "grid",
  gridTemplateColumns: "1fr 1fr",
  zIndex: cardLayers.target,
});
export const Target = styled.button({
  position: "absolute",
  inset: 0,
  border: 0,
  background: "transparent",
  zIndex: cardLayers.target,
  "&:hover": { boxShadow: "inset 0 0 0 2px var(--accent)" },
});
export const FighterExtras = styled.div({
  display: "flex",
  alignItems: "center",
  flexDirection: "column",
  gap: 2,
  whiteSpace: "nowrap",
  "[data-seat] &": {
    width: 148,
    marginInline: -13,
    flexFlow: "row wrap",
    justifyContent: "center",
    columnGap: spacing.xs,
    paddingTop: 3,
    lineHeight: 1.2,
    "& > *": {
      flexShrink: 0,
      maxWidth: "100%",
      flexWrap: "wrap",
      justifyContent: "center",
    },
  },
  '[data-focused="true"] &': {
    gridArea: "meta",
    minWidth: 0,
    flexFlow: "row wrap",
    justifyContent: "center",
    columnGap: spacing.xs,
    "& > [data-region=piles]": { justifyContent: "center" },
  },
});
export const LocalSummary = styled.div({
  display: "flex",
  alignItems: "center",
  justifyContent: "space-between",
  flexBasis: "100%",
  minWidth: 0,
  "& > *": { fontSize: "inherit" },
  "& > button": {
    minHeight: stageTouchSize,
    minWidth: stageTouchSize,
  },
  fontVariantNumeric: typography.numeric,
  color: "var(--text-muted)",
  fontSize: stageSize({ base: typography.size.caption, limit: 16 }),
});
export const SeatLabel = styled.div({
  color: "var(--text-muted)",
  display: "flex",
  alignItems: "center",
  gap: spacing.xs,
  fontSize: typography.size.tiny,
  b: { fontVariantNumeric: typography.numeric },
});
export const Phase = styled.span({
  color: "var(--info)",
  lineHeight: 1.2,
  fontSize: typography.size.tiny,
});
export const PointRows = styled.div({
  "[data-seat] &": { display: "contents" },
  display: "grid",
  gap: spacing.xs,
});
export const Points = styled.div({
  display: "flex",
  justifyContent: "center",
  alignItems: "center",
  gap: 2,
  fontSize: typography.size.micro,
  color: "var(--text)",
  img: { width: 8, height: 12 },
  'img[data-filled="false"]': { opacity: 0.23 },
  '&[data-point="HP"] img[data-filled="true"]': {
    filter: "drop-shadow(0 0 2px var(--health))",
  },
  '&[data-point="AP"] img[data-filled="true"]': {
    filter: "drop-shadow(0 0 2px var(--action-points))",
  },
  '&[data-point="SP"] img[data-filled="true"]': {
    filter: "drop-shadow(0 0 2px var(--skill-points))",
  },
});
export const Badges = styled.button({
  "[data-seat] &": { columnGap: 3 },
  display: "flex",
  alignItems: "center",
  whiteSpace: "nowrap",
  gap: 5,
  color: "var(--text-muted)",
  fontSize: typography.size.micro,
  "&&": { border: 0, background: "transparent", padding: "0 2px" },
});
export const Zone = styled.div({
  "[data-seat] &": {
    gap: 2,
    fontSize: typography.size.tiny,
    "& button": { padding: "1px" },
    "& button[data-zone]": {
      display: "inline-flex",
      alignItems: "center",
      justifyContent: "center",
      gap: 2,
      flex: "1 0 auto",
      maxWidth: "100%",
      whiteSpace: "normal",
      padding: "1px 2px",
      lineHeight: 1.15,
      color: "var(--text)",
      background: "var(--panel-raised)",
      "& span": { color: "var(--accent)" },
      '&[data-zone="judgment"] span': { color: "var(--accent-secondary)" },
      "&:hover, &:focus-visible": { borderColor: "var(--accent)" },
    },
  },
  display: "flex",
  flexWrap: "wrap",
  gap: spacing.xs,
  alignItems: "center",
  color: "var(--text-muted)",
  fontSize: typography.size.caption,
});
export const ZoneCard = styled.button({
  position: "relative",
  zIndex: cardLayers.raised,
  "&&": { padding: "1px 5px", borderRadius: radius.sm },
});
export const SkillShelf = styled.div({
  gridArea: "skills",
  position: "relative",
});
const skillViewportHeight = 141;
export const SkillViewport = styled.div({
  height: skillViewportHeight,
  "@media (pointer: coarse)": {
    height: stageSize({ base: skillViewportHeight, limit: 162 }),
  },
  overflow: "auto",
  overscrollBehavior: "contain",
  scrollbarWidth: "none",
  "&::-webkit-scrollbar": { display: "none" },
});
export const SkillCue = styled.span({
  position: "absolute",
  left: "50%",
  width: 7,
  height: 7,
  borderTop: "1px solid var(--border)",
  borderLeft: "1px solid var(--border)",
  pointerEvents: "none",
  '&[data-direction="up"]': {
    top: -7,
    transform: "translateX(-50%) rotate(45deg)",
  },
  '&[data-direction="down"]': {
    bottom: -5,
    transform: "translateX(-50%) rotate(225deg)",
  },
});
export const Skills = styled.div({
  display: "grid",
  gridAutoRows: `minmax(${stageSize({ base: 30, limit: 42 })}, auto)`,
  "@media (pointer: coarse)": {
    gridAutoRows: `minmax(${stageSize({ base: 36, limit: 56, screenMin: 26 })}, auto)`,
    "&& button": {
      fontSize: stageSize({ base: 15, limit: 24, screenMin: 12 }),
      paddingInline: 2,
    },
  },
  alignContent: "start",
  gap: spacing.xs,
  padding: "2px 4px 2px 2px",
  button: {
    minHeight: stageTouchSize,
    background: "var(--control)",
    border: "1px solid var(--hud-border)",
    borderRadius: radius.sm,
    color: "var(--text)",
    fontSize: stageSize({ base: 12, limit: 18 }),
    lineHeight: typography.lineHeight.tight,
    overflowWrap: "anywhere",
    boxShadow: "inset 0 1px var(--control-highlight)",
  },
  'button[aria-disabled="true"]': {
    background: "var(--hud-surface)",
    borderColor: "var(--border)",
    color: "var(--text-disabled)",
    boxShadow: "none",
    cursor: "default",
  },
  'button[aria-pressed="true"]': {
    background: "var(--selection)",
    borderColor: "var(--accent)",
    color: "var(--accent)",
  },
});
