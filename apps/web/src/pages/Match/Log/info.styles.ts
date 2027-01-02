import styled from "@emotion/styled";
import {
  panelScrollbar,
  stageSize,
  stageTouchSize,
  stageZoom,
} from "../../../shared/styles/mixins";
import {
  matchLayers,
  radius,
  shadow,
  spacing,
  typography,
} from "../../../shared/styles/tokens";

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
  padding: "12px 6px 6px",
  gap: 9,
  p: { fontSize: typography.size.small },
  h2: { fontSize: 17, marginBottom: 7 },
});
export const MatchCounters = styled.div({
  "&:is(button)": { minHeight: stageTouchSize },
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
export const InfoTabs = styled(Tabs)({
  display: "grid",
  gridTemplateColumns: "repeat(3, minmax(0, 1fr))",
  gap: 0,
  button: { paddingInline: 0, minHeight: stageTouchSize },
});
export const SeatFilters = styled.div({
  display: "grid",
  gridAutoFlow: "column",
  gridAutoColumns: "minmax(0, 1fr)",
  gap: 0,
  button: {
    minHeight: stageTouchSize,
    paddingInline: 0,
    borderRadius: radius.md,
    background: "var(--inset)",
    color: "var(--text-muted)",
  },
  'button[aria-pressed="true"]': {
    background: "var(--accent)",
    borderColor: "var(--accent)",
    color: "var(--canvas)",
  },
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
  fontSize: stageSize({ base: 12, limit: 17 }),
  lineHeight: 1.4,
  "& > div": { padding: "4px 0" },
  small: { display: "block", color: "var(--info)" },
});
export const EventLog = styled(Log)({
  lineHeight: 1.5,
  overflowWrap: "anywhere",
  "& > [data-heading], & > div > strong": {
    display: "block",
    fontWeight: 700,
    color: "var(--text)",
  },
  "& > [data-child]": {
    padding: "2px 0 2px 1em",
    borderLeft: "2px solid var(--border)",
  },
  "& > div + div:not([data-child])": {
    borderTop: "1px solid color-mix(in srgb, var(--border) 60%, transparent)",
  },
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
  whiteSpace: "normal",
  wordBreak: "break-all",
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
  // 结算文案在舞台缩放后容易小于可读字号，按屏幕尺寸排版。
  "& > div": { zoom: stageZoom },
  display: "grid",
  gridTemplateColumns: "minmax(0,1fr)",
  width: "100%",
  justifyItems: "center",
  // 提示可利用结算文案两侧的空白，放大上限保证最窄牌桌仍可容纳整行。
  "& > [data-command-hints]": {
    width: "max-content",
    zoom: "clamp(1, calc(1 / var(--stage-scale, 1)), 1.7)",
  },
  zIndex: matchLayers.controls,
  padding: "12px 24px",
  textShadow: "0 1px 8px var(--shadow)",
  h2: { color: "var(--accent)", fontSize: 32 },
  p: { marginBottom: 6 },
});
