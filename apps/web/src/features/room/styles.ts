import styled from "@emotion/styled";
import { choiceField } from "../../shared/styles/choiceField";
import { choiceButtonContract as choice } from "../../shared/styles/contracts";
import {
  choiceMenu,
  panelScrollbar,
  stageSize,
  stageTouchSize,
} from "../../shared/styles/mixins";
import {
  focusOutlineWidth,
  radius,
  spacing,
  typography,
} from "../../shared/styles/tokens";

export const Modes = styled.nav({
  display: "flex",
  flexWrap: "wrap",
  gap: "0.55rem",
  marginBottom: "1.25rem",
  button: {
    minHeight: stageSize({ base: 44, limit: 64, screenMin: 32 }),
    paddingInline: "0.9rem",
  },
  'button[aria-pressed="true"]': {
    borderColor: "var(--accent)",
    color: "var(--accent)",
    background: "var(--selection)",
  },
});

export const Setup = styled.section({
  display: "grid",
  gridTemplateRows: "auto minmax(0, 1fr) auto",
  gap: spacing.section,
  "@media (pointer: coarse)": { gap: 6 },
});

export const ModeHeading = styled.div({
  display: "flex",
  alignItems: "center",
  gap: spacing.regular,
  marginBottom: "1rem",
  "@media (pointer: coarse)": { marginBottom: 6 },
});

const rulesButtonSize = stageSize({ base: 40, limit: 54, screenMin: 26 });

export const RulesButton = styled.button({
  width: rulesButtonSize,
  height: rulesButtonSize,
  padding: 0,
  borderRadius: radius.round,
  color: "var(--accent)",
  fontWeight: typography.weight.bold,
});

export const RulesBody = styled.div({
  h3: { margin: "1.15rem 0 0.5rem", color: "var(--accent)" },
  "> p + p, > p + div, > div + p, > div + div": { marginTop: "0.5rem" },
  aside: {
    marginTop: "0.5rem",
    borderInlineStart: "2px solid var(--accent)",
    paddingInlineStart: spacing.regular,
    color: "var(--text-muted)",
    fontSize: typography.size.detail,
    lineHeight: typography.lineHeight.relaxed,
    strong: { color: "var(--text)" },
  },
});

export const RoomControls = styled.div({
  gridRow: 1,
  display: "flex",
  flexWrap: "wrap",
  gap: spacing.section,
  "@media (pointer: coarse)": {
    gap: spacing.sm,
    "label, > div": { gap: spacing.xs },
  },
  "&:empty": { display: "none" },
  "label, > div": { display: "flex", alignItems: "center", gap: "0.65rem" },
  'input[type="checkbox"]': { width: "1em", height: "1em", margin: 0 },
  ...choiceField({
    backgroundColor: "var(--control)",
    color: "var(--text)",
    border: "1px solid var(--control-border)",
    padding: "0.55rem",
    borderRadius: "0.4rem",
    font: "inherit",
  }),
});

export const RoomSeats = styled.section(panelScrollbar, {
  display: "grid",
  gridRow: 2,
  gridTemplateColumns: "repeat(4, minmax(0, 1fr))",
  "&[data-local]": {
    "& > article > span": {
      display: "flex",
      justifySelf: "stretch",
      justifyContent: "space-between",
      alignItems: "center",
      gap: spacing.xs,
      "& > span": { minWidth: 0 },
    },
    "& > article": {
      gridTemplateColumns: "minmax(0, 1fr)",

      "@media (pointer: coarse)": {
        minHeight: "min-content",
        gap: 2,
        padding: "3px 6px",
      },
    },
    "@media (pointer: coarse)": { gap: spacing.sm, paddingBlock: 0 },
  },
  alignContent: "start",
  gap: "0.85rem",
  overflowY: "auto",
  overscrollBehavior: "contain",
  padding: spacing.xs,
});

export const RoomSeat = styled.article({
  minHeight: 145,
  position: "relative",
  "button[data-seat-action]:enabled::after": {
    content: '""',
    position: "absolute",
    inset: 0,
    borderRadius: "inherit",
  },
  "&:has(button[data-seat-action]:enabled:hover)": {
    borderColor: "var(--accent)",
  },
  display: "grid",
  alignContent: "space-between",
  justifyItems: "start",
  gap: "0.65rem",
  padding: "0.9rem",
  "@media (pointer: coarse)": { gap: 5, padding: "8px 10px" },
  border: "1px solid var(--border)",
  borderRadius: radius["2xl"],
  background: "linear-gradient(145deg, var(--arena-glow), var(--panel) 75%)",
  "& > span": {
    color: "var(--text-muted)",
    fontSize: stageSize({ base: 14, limit: 21, screenMin: 10 }),
  },
  strong: {
    fontSize: stageSize({ base: 18, limit: 27, screenMin: 14 }),
    overflowWrap: "anywhere",
    minWidth: 0,
  },
  '&[data-occupant="player"]:not([aria-current="false"])': {
    borderColor: "var(--accent)",
    strong: { color: "var(--accent)" },
  },
  '&[data-occupant="empty"]': {
    borderStyle: "dashed",
    background: "var(--hud-surface)",
    strong: { color: "var(--text-muted)" },
  },
});

export const SeatActions = styled.div({
  display: "flex",
  flexWrap: "wrap",
  gap: spacing.xs,
  "&:empty": { display: "none" },
});
export const RoomActions = styled.div({
  gridRow: 3,
  "@media (pointer: coarse)": { button: { minHeight: stageTouchSize } },
  display: "flex",
  justifyContent: "flex-end",
  gap: spacing.regular,
});

export const SeatButton = styled.button({
  display: "inline-flex",
  alignItems: "center",
  justifyContent: "center",
  gap: choice.gap,
  minHeight: choice.height,
  padding: 0,
  paddingInline: choice.paddingInline,
  borderRadius: "0.5em",
  whiteSpace: "nowrap",
  "& svg": { width: choice.icon, height: choice.icon },
});

export const BotChoices = styled.div(choiceMenu("stage"), {
  "&:popover-open": { display: "grid", gap: choice.gap },
  "& > button:where(:not([role]))": {
    border: 0,
    justifyContent: "space-between",
    paddingInline: `calc(${choice.paddingInline} + 0.0625em)`,
    background: "transparent",
    outlineOffset: -focusOutlineWidth,
    "&:hover:not([aria-current=true])": { background: "var(--control)" },
    "&[aria-current=true]": {
      background: "var(--selection)",
      color: "var(--accent)",
    },
  },
  positionArea: "top",
  positionTryFallbacks: "flip-block",
  margin: "0.35rem auto",
  boxShadow: "0 6px 22px rgb(0 0 0 / 25%)",
});

export const LobbyLayout = styled.section({
  minHeight: 0,
  padding: "20px 28px",
  "@media (pointer: coarse)": {
    paddingBlock: spacing.md,
    "& > nav": { marginBottom: spacing.sm },
  },
  fontSize: stageSize({ base: 16, limit: 26, screenMin: 13 }),
  overflow: "clip",
  "&:not([hidden])": {
    display: "grid",
    gridTemplateRows: "auto auto minmax(0, 1fr)",
  },
});

export const SeatOrder = styled.div({
  "&&": { gap: 0 },
  label: {
    position: "relative",
    padding: "0.55rem 0.85rem",
    border: "1px solid var(--control-border)",
    background: "var(--control)",
    cursor: "pointer",
  },
  "label:first-of-type": { borderRadius: "0.4rem 0 0 0.4rem" },
  "label:last-of-type": { borderRadius: "0 0.4rem 0.4rem 0", marginLeft: -1 },
  "label:has(:checked)": {
    color: "var(--accent)",
    background: "var(--selection)",
    borderColor: "var(--accent)",
    zIndex: 1,
  },
  "label:has(:focus-visible)": {
    outline: "2px solid var(--accent)",
    outlineOffset: 3,
  },
  input: {
    position: "absolute",
    inset: 0,
    width: "100%",
    height: "100%",
    opacity: 0,
    cursor: "pointer",
    margin: 0,
  },
});
