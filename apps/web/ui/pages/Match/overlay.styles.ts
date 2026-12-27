import styled from "@emotion/styled";
import { choiceField } from "../../styles/choiceField";
import { scrollBody, stageZoom } from "../../styles/mixins";
import {
  cardSize,
  matchLayers,
  radius,
  shadow,
  spacing,
  typography,
} from "../../styles/tokens";
import { cardLayout } from "./cards.styles";

export const HelpLayer = styled.div({
  position: "absolute",
  inset: "calc(-1 * var(--header-height)) 0 0",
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
  "&:has(> [data-command-hints])": {
    width: 520,
    "& > [data-command-hints]": { display: "flex", marginTop: 10 },
  },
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
export const CharacterPile = styled(PileLayer)({
  "@media (pointer: coarse)": {
    zoom: stageZoom,
    padding: 4,
    "& > section": { paddingBlock: 4, gap: 4 },
    "header button": { minWidth: 44, minHeight: 44 },
    "& [role=tooltip]": { fontSize: 14, maxHeight: "calc(100% - 16px)" },
    // 触屏逐张点选，取消叠牌的绝对定位和边缘命中区。
    "& [data-card-row]": {
      minHeight: 0,
      overflowY: "auto",
      overscrollBehavior: "contain",
      display: "grid",
      gridTemplateColumns: `repeat(auto-fit, ${cardSize.width}px)`,
      gridAutoRows: cardSize.height,
      justifyContent: "center",
      gap: spacing.sm,
      height: "auto",
      paddingBlock: 3,
      marginTop: 0,
      touchAction: "auto",
      "& > div": { position: "static" },
      "& > div:not(:last-child)": { pointerEvents: "auto" },
      "& > div button::after": { display: "none" },
    },
  },
});
export const PileFilters = styled.div({
  display: "flex",
  gap: spacing.sm,
  ...choiceField(
    {
      font: "inherit",
      color: "var(--text)",
      backgroundColor: "var(--panel-raised)",
      border: "1px solid var(--control-border)",
      borderRadius: radius.md,
      padding: spacing.sm,
    },
    "input",
  ),
  input: { width: "12em" },
});
export const PileGrid = styled.div(scrollBody, {
  display: "grid",
  gridTemplateColumns: `repeat(auto-fill,${cardSize.width}px)`,
  gap: spacing.md,
  alignContent: "start",
  justifyContent: "center",
  overflowX: "hidden",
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
