import { keyframes } from "@emotion/react";
import styled from "@emotion/styled";
import { panelScrollbar } from "../../styles/mixins";
import {
  cardLayers,
  cardSize,
  matchLayers,
  radius,
  shadow,
  spacing,
  typography,
} from "../../styles/tokens";

export const EventFace = styled.span({
  whiteSpace: "nowrap",
  span: {
    background: "#fff6e4",
    borderRadius: "3px",
    paddingInline: "0.15em",
    fontWeight: 700,
    textShadow: "none",
  },
});
export const Board = styled.section({
  isolation: "isolate",
  display: "grid",
  gridTemplateColumns: "minmax(0, 1fr) 228px",
  gridTemplateRows: "minmax(0, 1fr) 174px",
  position: "relative",
  background:
    "radial-gradient(ellipse at 42% 38%, var(--arena-glow) 0%, var(--panel) 45%, var(--header) 85%)",
  gap: spacing.sm,
  padding: "0 10px 10px",
  minHeight: 0,
  fontSize: typography.size.compact,
  button: { padding: "5px 9px" },
});
export const Arena = styled.section({
  position: "relative",

  "&::before, &::after": {
    content: '""',
    pointerEvents: "none",
    position: "absolute",
    left: "50%",
    top: "48%",
    width: 218,
    aspectRatio: "1",
    transform: "translate(-50%, -50%) rotate(45deg)",
    border: "1px solid var(--arena-decoration)",
    borderRadius: 28,
  },
  "&::after": { width: 250, borderColor: "var(--arena-decoration-faint)" },
});
export const SeatSlot = styled.div({
  position: "absolute",
  width: 122,
  transform: "translateX(-50%)",
  zIndex: matchLayers.content,
});
export const FighterPosition = styled.div({
  position: "relative",
  width: 122,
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
    columnGap: 4,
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
    content: '"◇"',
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
    "& img": { width: 27, height: 27 },
    "& h2": {
      fontSize: typography.size.tiny,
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
  img: { width: 60, height: 60 },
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
    alignItems: "flex-end",
    textAlign: "right",
    alignSelf: "end",
    gap: 5,
    paddingBottom: 4,
    "& > div": { flexWrap: "wrap", justifyContent: "flex-end" },
  },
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
  img: { width: 13, height: 13 },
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
export const Controls = styled.section({
  gridColumn: "1 / 2",
  gridRow: "1 / 2",
  position: "absolute",
  inset: "auto 20% 8px",
  zIndex: matchLayers.controls,
  display: "grid",
  justifyItems: "center",
  textAlign: "center",
  gap: 5,
  padding: 6,
  textShadow: shadow.text,
  h2: { fontSize: typography.size.body, color: "var(--accent)" },
  p: { fontSize: typography.size.caption },
  '&[data-card-preview="true"]': {
    gridRow: "1 / -1",
    inset: "50% auto auto 50%",
    transform: "translate(-50%, -50%)",
    width: "max-content",
    minWidth: "min(290px, 75%)",
    maxWidth: "94%",
    display: "flex",
    flexDirection: "column",
    alignItems: "center",
    maxHeight: "calc(100% - 24px)",
    overflow: "hidden",
    zIndex: matchLayers.decision,
    gap: spacing.sm,
    padding: spacing.md,
    background: "var(--panel-raised)",
    border: "1px solid var(--card-border)",
    borderRadius: radius.md,
    boxShadow: shadow.floating,
  },
});
export const Actions = styled.div({
  display: "flex",
  justifyContent: "center",
  alignItems: "center",
  flexWrap: "wrap",
  gap: 5,
});
export const DrawButton = styled.button({
  "&&": {
    width: 36,
    height: 36,
    padding: 0,
    fontVariantNumeric: typography.numeric,
  },
});
export const Footer = styled.footer({
  zIndex: matchLayers.content,
  gridColumn: "1 / -1",
  display: "grid",
  gridTemplateColumns: "158px minmax(0, 1fr) 295px",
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
    color: "var(--danger)",
    border: 0,
    background: "transparent",
    fontSize: typography.size.caption,
  },
});
export const EquipmentSlots = styled.div({
  "[data-seat] &": {
    gridArea: "gear",
    gridTemplateColumns: "repeat(2,minmax(0,1fr))",
    gap: 2,
    "& > *": {
      gridColumn: "1/-1",
      height: 16,
      lineHeight: "16px",
      padding: 0,
      textAlign: "center",
      fontSize: typography.size.tiny,
    },
    "& > button": {
      position: "relative",
      zIndex: cardLayers.target,
      gridTemplateColumns: "12px minmax(0,1fr)",
      gap: 1,
      paddingInline: 2,
      background: "var(--inset-translucent)",
      color: "var(--text)",
      "& span": { color: "var(--accent)" },
      "&:hover": { background: "var(--panel-raised)" },
    },
    '& > [data-half="true"]': {
      gridColumn: "span 1",
      display: "block",
      "& span": { display: "none" },
      "& strong": {
        display: "block",
        fontSize: typography.size.micro,
        fontWeight: 500,
      },
    },
  },
  display: "grid",
  gap: 3,
});
export const EmptySlot = styled.div({
  height: 25,
  padding: "3px 8px",
  borderRadius: radius.xs,
  color: "var(--text-disabled)",
  background: "var(--inset-translucent)",
  boxShadow: shadow.inset,
});
export const FilledSlot = styled.button({
  display: "grid",
  gridTemplateColumns: "16px minmax(0, 1fr) auto",
  height: 25,
  alignItems: "center",
  gap: 5,
  textAlign: "left",
  color: "var(--text-inverse)",
  background:
    "linear-gradient(100deg, var(--card-surface), var(--card-highlight))",
  fontSize: typography.size.caption,
  "&&": { border: 0, borderRadius: radius.xs, padding: "2px 7px" },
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
  color: "var(--text-muted)",
  fontSize: typography.size.caption,
});
export const LocalFighter = styled.div({
  display: "grid",
  gridTemplateAreas: '"meta skills card"',
  gridTemplateColumns: "minmax(0, 1fr) 86px 110px",
  alignItems: "end",
  gap: 7,
});
export const CardRow = styled.div({
  containerType: "inline-size",
  '&[data-browsable="true"]:not(:has([data-position]))': {
    touchAction: "pan-y",
  },
  // Raise only one card. Pointer browsing takes precedence over keyboard focus.
  "&:not(:has([data-position], [data-browsing]))": {
    "& > div:hover, &:not(:has(> div:hover)) > div:has(:focus-visible)": {
      zIndex: cardLayers.raised,
    },
  },
  // A raised card must not capture the exposed edges of the following cards.
  "& > div:not(:last-child)": {
    pointerEvents: "none",
    '&:not(:has([data-dragging="true"])) button::after': {
      content: '""',
      position: "absolute",
      left: -2,
      top: -2,
      bottom: -2,
      width: "var(--card-hit)",
      pointerEvents: "auto",
      cursor: "inherit",
    },
  },
  maxWidth: "100%",
  minWidth: 0,
  flexShrink: 1,
  position: "relative",
  height: cardSize.height,
  marginTop: 6,
  touchAction: "none",
  userSelect: "none",
});
export const CardSlot = styled.div({
  '&&[data-browsing="true"]': {
    zIndex: cardLayers.dropSlot,
    transform: "translateY(-6px)",
    outline: "2px solid var(--accent)",
    borderRadius: radius.xl,
  },
  '&:has([data-dragging="true"])': {
    pointerEvents: "none",
    zIndex: cardLayers.dragging,
  },
  position: "absolute",
  height: "100%",
  width: cardSize.width,

  '&[data-drop-slot="true"]': {
    zIndex: cardLayers.dropSlot,
    pointerEvents: "none",
  },
});
const cardLayout = {
  display: "grid",
  gridTemplateRows: "1fr auto 1fr",
  textAlign: "left",
  alignItems: "start",
  strong: {
    gridRow: 2,
    textAlign: "center",
    textWrap: "balance",
    lineHeight: typography.lineHeight.compact,
    fontSize: typography.size.body,
  },
} as const;

export const CardBack = styled.img({
  position: "absolute",
  inset: 0,
  width: "100%",
  height: "100%",
  objectFit: "cover",
  borderRadius: "inherit",
  pointerEvents: "none",
});
export const PlayCard = styled.button({
  background:
    "linear-gradient(150deg, var(--card-highlight), var(--card-surface))",
  color: "var(--text-inverse)",
  width: "100%",
  height: "100%",
  position: "relative",
  ...cardLayout,
  padding: "6px !important",
  border: "2px solid var(--card-border)",
  borderRadius: radius.xl,
  "&:hover, &:focus-visible": { borderColor: "var(--accent-hover)" },
  '&[aria-pressed="true"]': {
    background: "var(--card-selected)",
    transform: "translateY(-5px)",
    borderColor: "var(--accent-hover)",
  },
  '&[aria-disabled="true"]': {
    color: "var(--card-text-disabled)",
    filter: "grayscale(0.85) brightness(0.72)",
  },
});
export const PreviewCards = styled.div(panelScrollbar, {
  maxWidth: "100%",
  minHeight: 0,
  overflowY: "auto",
  overflowX: "hidden",
  overscrollBehavior: "contain",
  display: "grid",
  gap: spacing.sm,
  gridTemplateColumns: "minmax(0,1fr)",
});
export const PreviewZone = styled.section({
  display: "grid",
  justifyItems: "center",
  gridTemplateColumns: "minmax(0,1fr)",
  gap: 4,
  background: "var(--inset-translucent)",
  borderRadius: radius.lg,
  padding: "4px 8px",
});
export const DropSlot = styled.div({
  height: "100%",
  borderRadius: radius.xl,
  border: "2px dashed var(--accent)",
  background: "var(--drop-surface)",
  "&::before": {
    content: '""',
    position: "absolute",
    top: 0,
    bottom: 0,
    left: -4,
    width: 3,
    borderRadius: 2,
    background: "var(--accent)",
    boxShadow: "0 0 8px var(--accent)",
  },
});
export const DragGhost = styled(PlayCard.withComponent("div"))({
  position: "absolute",
  width: cardSize.width,
  height: "100%",
  zIndex: cardLayers.dragging,
  pointerEvents: "none",
  opacity: 0.78,
  transform: "translateY(-12px) rotate(-3deg)",
  boxShadow: shadow.floating,
});
export const CardTop = styled.span({
  whiteSpace: "nowrap",
  flexWrap: "wrap",
  display: "flex",
  justifyContent: "space-between",
  fontSize: typography.size.tiny,
  fontWeight: typography.weight.semibold,
});
export const CardType = styled.span({
  alignSelf: "end",
  fontSize: typography.size.micro,
  letterSpacing: "-0.08em",
  wordBreak: "keep-all",
  lineHeight: typography.lineHeight.compact,
});
export const PickIndex = styled.span({
  position: "absolute",
  inset: "auto auto 22px 2px",
  borderRadius: radius.round,
  width: 20,
  height: 20,
  display: "grid",
  placeItems: "center",
  background: "var(--selection)",
  color: "var(--text)",
});
export const StoryTasks = styled.ul({
  listStyle: "none",
  margin: "0.75rem 0 0",
  padding: 0,
  fontSize: typography.size.small,
  li: {
    display: "grid",
    gridTemplateColumns: "auto 1fr auto",
    alignItems: "center",
    gap: spacing.xs,
    paddingBlock: spacing.xs,
  },
  input: {
    appearance: "none",
    margin: 0,
    width: "1em",
    height: "1em",
    border: "1px solid var(--text-muted)",
    borderRadius: 3,
    display: "grid",
    placeItems: "center",
    opacity: 1,
  },
  "input:checked": {
    borderColor: "var(--accent)",
    color: "var(--accent)",
    "&::after": {
      content: '""',
      width: "0.3em",
      height: "0.55em",
      border: "solid currentColor",
      borderWidth: "0 2px 2px 0",
      transform: "translateY(-0.06em) rotate(45deg)",
    },
  },
  "span:last-child": {
    fontVariantNumeric: typography.numeric,
    whiteSpace: "nowrap",
  },
  "input:checked ~ span": {
    textDecoration: "line-through",
    color: "var(--text-muted)",
  },
});
export const Sidebar = styled.aside({
  "& > section": { userSelect: "text", overflowY: "auto" },
  background: "var(--inset-translucent)",
  display: "flex",
  flexDirection: "column",
  minHeight: 0,
  padding: "12px 8px 6px 12px",
  gap: 9,
  p: { fontSize: typography.size.small },
  h2: { fontSize: 17, marginBottom: 7 },
});
export const MatchCounters = styled.div({
  display: "flex",
  justifyContent: "space-between",
  flexWrap: "wrap",
  alignItems: "center",
  gap: 3,
  "& > span:first-of-type": { color: "var(--accent)" },
  padding: "5px 7px",
  border: "1px solid var(--hud-border)",
  borderRadius: radius.md,
  background: "var(--hud-surface)",
  color: "var(--text-muted)",
  fontSize: typography.size.tiny,
  whiteSpace: "nowrap",
  strong: { color: "var(--accent)", fontVariantNumeric: typography.numeric },
});
export const Tabs = styled.div({
  display: "flex",
  flexWrap: "wrap",
  gap: spacing.xs,
  button: { background: "transparent", border: 0, borderRadius: 0 },
  'button[aria-pressed="true"]': {
    color: "var(--accent)",
    boxShadow: "inset 0 -1px var(--accent)",
  },
});
export const SeatFilters = styled(Tabs)({
  display: "grid",
  gridAutoFlow: "column",
  gridAutoColumns: "minmax(0, 1fr)",
  gap: 0,
  button: { paddingInline: 0 },
});
export const ChatForm = styled.form({
  display: "flex",
  gap: 5,
  input: {
    minWidth: 0,
    flex: 1,
    color: "var(--text)",
    font: "inherit",
    border: "1px solid var(--border)",
    borderRadius: radius.sm,
    background: "var(--inset)",
    padding: "5px 7px",
  },
  button: { whiteSpace: "nowrap" },
});
export const Log = styled.div(panelScrollbar, {
  userSelect: "text",
  '[data-rotated="true"] &': { touchAction: "none" },
  flex: 1,
  minHeight: 0,
  overflow: "auto",
  overscrollBehavior: "contain",
  paddingRight: 5,
  color: "var(--text-muted)",
  fontSize: typography.size.caption,
  lineHeight: 1.4,
  "& > div": { padding: "4px 0" },
  small: { display: "block", color: "var(--info)" },
});
export const EventLog = styled(Log)({
  lineHeight: 1.5,
  overflowWrap: "anywhere",
  "& > div + div": {
    borderTop: "1px solid color-mix(in srgb, var(--border) 60%, transparent)",
  },
});
const arrive = keyframes({ from: { opacity: 0 }, to: { opacity: 1 } });
export const Center = styled.div({
  gridArea: "1 / 1 / 2 / 2",
  position: "absolute",
  inset: "210px 20% 100px",
  zIndex: matchLayers.status,
  display: "grid",
  alignContent: "center",
  justifyItems: "center",
  textAlign: "center",
  gap: spacing.sm,
  pointerEvents: "none",
});
export const Broadcast = styled.div({
  maxWidth: "100%",
  padding: "6px 14px",
  color: "var(--accent)",
  textShadow: shadow.text,
  "@media (prefers-reduced-motion: no-preference)": {
    animation: `${arrive} 200ms ease-out`,
  },
});
export const CenterCards = styled.div({
  display: "flex",
  gap: 5,
  justifyContent: "center",
  "& > div": { width: 70, height: 96 },
});
export const CardDetailHeader = styled.div({
  flexWrap: "wrap",
  b: { color: "var(--accent)", whiteSpace: "nowrap" },

  display: "flex",
  alignItems: "baseline",
  gap: spacing.sm,
  marginBottom: spacing.xs,
  paddingBottom: spacing.xs,
  borderBottom: "1px solid var(--border)",
  strong: { fontSize: typography.size.body },
  small: { fontSize: typography.size.caption, color: "var(--text-muted)" },
  "& > span": {
    background: "var(--card-surface)",
    color: "var(--text-inverse)",
    padding: "1px 5px",
    borderRadius: radius.sm,
    marginLeft: "auto",
    fontSize: typography.size.body,
    fontWeight: typography.weight.semibold,
    whiteSpace: "nowrap",
  },
});
export const LogEntity = styled.span({
  color: "var(--text)",
  cursor: "help",
  "&:hover": { color: "var(--accent)", textDecoration: "underline" },
});
export const CharacterDetails = styled.div({
  display: "flex",
  gap: spacing.sm,
  section: { flex: 1 },
  "p + p": { marginTop: spacing.xs },
  "p strong": { color: "var(--accent)" },
});
export const Inspector = styled.section(panelScrollbar, {
  "&[data-compact]": { width: "max-content", maxWidth: 320 },
  "&:has(> div:only-child)": { width: 340, maxHeight: "calc(100% - 16px)" },
  "&:has(section + section)": { width: 650, maxWidth: "95%" },
  position: "absolute",
  zIndex: matchLayers.details,
  visibility: "hidden",
  width: 265,
  maxHeight: 240,
  overflow: "auto",
  overscrollBehavior: "contain",
  pointerEvents: "none",
  background: "var(--panel-raised)",
  borderRadius: radius.md,
  padding: spacing.sm,
  fontSize: typography.size.small,
  boxShadow: shadow.floating,
  p: { color: "var(--text)", whiteSpace: "pre-line" },
});
export const Result = styled.section({
  zIndex: matchLayers.controls,
  padding: "12px 24px",
  textShadow: "0 1px 8px var(--shadow)",
  h2: { color: "var(--accent)", fontSize: 32 },
  p: { marginBottom: 6 },
});
export const SkillShelf = styled.div({
  gridArea: "skills",
  position: "relative",
});
export const SkillViewport = styled.div({
  height: 141,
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
  gridAutoRows: "minmax(30px, auto)",
  alignContent: "start",
  gap: spacing.xs,
  padding: "2px 4px 2px 2px",
  button: {
    background: "var(--control)",
    border: "1px solid var(--hud-border)",
    borderRadius: radius.sm,
    color: "var(--text)",
    fontSize: typography.size.caption,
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
export const HelpLayer = styled.div({
  position: "absolute",
  inset: "-46px 0 0",
  zIndex: matchLayers.help,
  overflow: "hidden",
  outline: "none",
});
export const Spotlight = styled.div({
  position: "absolute",
  outline: "1px solid var(--accent)",
  boxShadow: "0 0 0 200vmax var(--scrim)",
  borderRadius: radius.xs,
  pointerEvents: "none",
});
export const HelpShade = styled.div({
  position: "absolute",
  inset: 0,
  background: "var(--scrim)",
});
export const HelpNote = styled.section({
  position: "absolute",
  top: 60,
  width: 280,
  padding: 13,
  background: "var(--control)",
  border: "1px solid var(--control-border)",
  borderRadius: radius.lg,
  boxShadow: shadow.floating,
  left: 16,
  h2: {
    color: "var(--accent)",
    fontSize: typography.size.body,
    marginBottom: 6,
  },
  p: {
    color: "var(--text)",
    fontSize: typography.size.small,
    lineHeight: typography.lineHeight.reading,
    whiteSpace: "pre-line",
    marginBottom: 8,
  },
});
export const PanelHeader = styled.header({
  width: "100%",
  display: "flex",
  justifyContent: "space-between",
  alignItems: "flex-start",
  gap: spacing.sm,
});

export const DisplayCard = styled.div({
  position: "relative",
  ...cardLayout,
  strong: { ...cardLayout.strong, fontSize: typography.size.small },
  lineHeight: typography.lineHeight.compact,
  padding: spacing.xs,
  borderRadius: radius.md,
  background: "var(--card-surface)",
  color: "var(--text-inverse)",
  fontSize: typography.size.tiny,
});

export const PileLayer = styled(HelpLayer)({
  inset: 0,
  background: "var(--scrim)",
  display: "grid",
  placeItems: "center",
  padding: "5% 8%",
  gridTemplateRows: "minmax(0,1fr)",
  gridTemplateColumns: "minmax(0,1fr)",
});
export const PileFilters = styled.div({
  display: "flex",
  gap: spacing.sm,
  "input, [role=combobox]": {
    font: "inherit",
    color: "var(--text)",
    background: "var(--panel-raised)",
    border: "1px solid var(--control-border)",
    borderRadius: radius.md,
    padding: spacing.sm,
  },
  input: { width: "12em" },
});
export const PileGrid = styled.div(panelScrollbar, {
  display: "grid",
  gridTemplateColumns: `repeat(auto-fill,${cardSize.width}px)`,
  gap: spacing.md,
  alignContent: "start",
  justifyContent: "center",
  overflowY: "auto",
  overflowX: "hidden",
  overscrollBehavior: "contain",
  borderRadius: radius.lg,
  padding: spacing.sm,
  background: "var(--inset-translucent)",
  "& [data-dragging=true]": {
    transform: "translate(var(--drag-x),var(--drag-y))",
  },
  "& > div": {
    display: "grid",
    gridTemplateRows: `auto ${cardSize.height}px`,
    gap: 6,
    textAlign: "center",
    fontSize: typography.size.small,
    color: "var(--text-muted)",
  },
});

export const Duel = styled.div({
  position: "absolute",
  zIndex: 2,
  top: "50%",
  left: "50%",
  transform: "translate(-50%, -50%)",
  background: "linear-gradient(135deg,var(--panel-raised),var(--panel))",
  border: "1px solid var(--accent)",
  borderRadius: radius.md,
  padding: "8px 20px 12px",
  boxShadow: "0 8px 28px var(--scrim)",
  color: "var(--accent)",
  fontSize: typography.size.small,
  "& > strong": { display: "block", marginBottom: 6 },
  "& > section": { display: "flex", alignItems: "center", gap: 14 },
  "& figure": { margin: 0, perspective: 500 },
  "& figcaption": { marginBottom: 5 },
  "& + *": { visibility: "hidden" },
});
export const DuelSlot = styled.div({
  width: 76,
  height: 104,
  position: "relative",
  borderRadius: radius.md,
  background: "var(--header)",
  display: "grid",
  placeItems: "center",
  boxShadow: "inset 0 0 0 1px var(--accent-secondary)",
  "& > div": { position: "absolute", inset: 0 },
  '&[data-winner="true"]': {
    boxShadow: "0 0 0 2px var(--accent),0 0 18px var(--selection-glow)",
  },
});
