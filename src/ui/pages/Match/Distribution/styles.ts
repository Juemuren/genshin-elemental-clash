import styled from "@emotion/styled";
import {
  cardLayers,
  matchLayers,
  radius,
  shadow,
  spacing,
  typography,
} from "../../../styles/tokens";

export const Backdrop = styled.div({
  position: "absolute",
  inset: 0,
  gridColumn: "1 / 2",
  gridRow: "1 / -1",
  zIndex: matchLayers.decision,
  display: "grid",
  placeItems: "center",
  background: "var(--scrim)",
  padding: 12,
  gridTemplateRows: "minmax(0,1fr)",
  gridTemplateColumns: "minmax(0,1fr)",
});
export const Panel = styled.section({
  width: "min(1160px, 98%)",
  maxHeight: "100%",
  overflow: "auto",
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
export const Columns = styled.div({
  display: "grid",
  gridTemplateColumns: "repeat(auto-fit,minmax(min(100%,320px),1fr))",
  gap: spacing.sm,
});
export const Lane = styled.section({
  borderRadius: radius.lg,
  padding: 8,
  background: "var(--inset-translucent)",
  border: "1px solid var(--border)",
  display: "grid",
  gap: 8,
  alignContent: "start",
  justifyItems: "center",
  minWidth: 0,
  '&[data-active="true"]': {
    borderColor: "var(--accent)",
    background: "var(--selection)",
  },
  '&[data-over="true"]': { boxShadow: "inset 0 0 0 2px var(--accent)" },
  '& > button[aria-pressed="true"]': {
    color: "var(--accent)",
    borderColor: "var(--accent)",
  },
});
export const Row = styled.div({
  display: "flex",
  gap: 5,
  justifyContent: "center",
  flexWrap: "wrap",
  width: "100%",
  minHeight: 115,
});
export const Cell = styled.div({
  position: "relative",
  width: 84,
  height: 115,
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
  width: 84,
  height: 115,
  display: "grid",
  placeItems: "center",
  border: "1px dashed var(--control-border)",
  borderRadius: radius.xl,
  color: "var(--control-indicator)",
  background: "var(--inset-translucent)",
});
