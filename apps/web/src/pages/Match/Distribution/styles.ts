import styled from "@emotion/styled";
import { panelScrollbar } from "../../../shared/styles/mixins";
import {
  cardLayers,
  cardSize,
  matchLayers,
  radius,
  shadow,
  spacing,
  typography,
} from "../../../shared/styles/tokens";

export const Backdrop = styled.div({
  position: "absolute",
  inset: 0,
  gridColumn: "1 / 2",
  gridRow: "1 / -1",
  zIndex: matchLayers.decision,
  display: "grid",
  placeItems: "center",
  background: "var(--scrim)",
  padding: spacing.md,
  gridTemplateRows: "minmax(0,1fr)",
  gridTemplateColumns: "minmax(0,1fr)",
});
export const Panel = styled.section({
  width: "min(1160px, 98%)",
  maxHeight: "100%",
  gridTemplateColumns: "minmax(0,1fr)",
  gridTemplateRows: "auto minmax(0,1fr) auto",
  display: "grid",
  gap: spacing.sm,
  padding: spacing.md,
  background: "linear-gradient(155deg,var(--panel-raised),var(--panel))",
  border: "1px solid var(--control-border)",
  borderRadius: radius.xl,
  boxShadow: shadow.floating,
  textAlign: "center",
  userSelect: "none",
  h2: { color: "var(--accent)", fontSize: typography.size.body },
  p: { fontSize: typography.size.caption },
});
export const Body = styled.div(panelScrollbar, {
  overflowY: "auto",
  overflowX: "hidden",
  overscrollBehavior: "contain",
  display: "grid",
  gridTemplateColumns: "minmax(0,1fr)",
  gap: spacing.sm,
});
export const Heading = styled.div({
  display: "flex",
  alignItems: "center",
  justifyContent: "center",
  gap: spacing.sm,
  flexWrap: "wrap",
  'button[aria-pressed="true"]': {
    color: "var(--accent)",
    borderColor: "var(--accent)",
  },
});
export const Hint = styled.button({
  "&&": {
    borderRadius: radius.round,
    width: 22,
    height: 22,
    padding: 0,
    fontSize: typography.size.small,
    color: "var(--text-muted)",
    background: "transparent",
    border: "1px solid var(--control-border)",
  },
  "&&:hover,&&:focus-visible": {
    color: "var(--accent)",
    borderColor: "var(--accent)",
  },
});
export const Columns = styled.div({
  display: "grid",
  gridTemplateColumns: "repeat(auto-fit,minmax(min(100%,304px),1fr))",
  gap: spacing.sm,
});
export const Lane = styled.section({
  containerType: "inline-size",
  borderRadius: radius.lg,
  padding: spacing.sm,
  background: "var(--inset-translucent)",
  border: "1px solid transparent",
  display: "grid",
  gap: spacing.sm,
  alignContent: "start",
  gridTemplateColumns: "minmax(0,1fr)",
  justifyItems: "center",
  minWidth: 0,
  '&[data-active="true"]': {
    borderColor: "var(--accent)",
    background: "var(--selection)",
  },
  '&[data-valid="true"]': {
    borderColor: "var(--accent)",
    borderStyle: "dashed",
  },
  '&[data-over="true"]': { boxShadow: "inset 0 0 0 2px var(--accent)" },
});
export const Row = styled.div({
  display: "flex",
  gap: cardSize.gap,
  justifyContent: "center",
  alignItems: "flex-start",
  width: "100%",
  minWidth: 0,
  minHeight: cardSize.height + 6,
  "& > [data-card-row]": { minWidth: cardSize.width },
});
export const More = styled.span({
  alignSelf: "center",
  color: "var(--text-muted)",
  letterSpacing: 2,
});
export const Cell = styled.div({
  position: "relative",
  width: "100%",
  height: "100%",
  touchAction: "none",
  '&[data-dragging="true"]': {
    pointerEvents: "none",
    opacity: 0.85,
    zIndex: cardLayers.dragging,
  },
  '&[data-target="true"]': {
    outline: "2px solid var(--accent)",
    borderRadius: radius.xl,
  },
});
export const Empty = styled.button({
  width: cardSize.width,
  flexShrink: 0,
  marginTop: 6,
  height: cardSize.height,
  "@container (max-width: 340px)": { width: 58 },
  display: "grid",
  placeItems: "center",
  border: "1px dashed var(--control-border)",
  borderRadius: radius.xl,
  color: "var(--control-indicator)",
  background: "var(--inset-translucent)",
});
