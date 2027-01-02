import styled from "@emotion/styled";
import { panelScrollbar, stageSize } from "../../../shared/styles/mixins";
import {
  cardLayers,
  cardSize,
  radius,
  shadow,
  spacing,
  typography,
} from "../../../shared/styles/tokens";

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
    "& > button:where(:not([role]))": {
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
export const HandArea = styled.div({ minWidth: 0, marginLeft: spacing.sm });
export const HandViewport = styled.section({
  minWidth: 0,
  borderRadius: radius.xl,
  '&[data-swapping="true"]': {
    background: "var(--selection)",
    boxShadow: "0 0 0 2px var(--accent), 0 0 14px var(--selection)",
    '& [data-moving="true"] button': {
      boxShadow: "inset 0 0 0 3px var(--accent), inset 0 0 18px var(--accent)",
      borderColor: "var(--text-inverse)",
    },
  },
  "@media (prefers-reduced-motion: no-preference)": {
    transition: "box-shadow 160ms, background-color 160ms",
  },
  "@media (pointer: coarse)": {
    overflowX: "auto",
    scrollbarWidth: "none",
    "& [data-zone=hand]": { minWidth: "var(--hand-width)" },
  },
});
export const HandTools = styled.div({
  display: "flex",
  marginLeft: "auto",
  alignSelf: "flex-end",
  height: 19,
  minWidth: "max-content",
  alignItems: "flex-end",
  gap: spacing.xs,
});
export const HandHeader = styled.div({
  display: "flex",
  alignItems: "center",
  gap: 7,
  minHeight: 19,
  color: "var(--text-muted)",
  fontSize: typography.size.caption,
});
export const Judgments = styled.div({
  display: "flex",
  alignItems: "center",
  gap: 7,
  "&:empty": { display: "none" },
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
export const cardLayout = {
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
  "[data-zone=hand] & strong": {
    fontSize: stageSize({ base: 16, limit: 24, screenMin: 12 }),
  },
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
  gap: spacing.xs,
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
