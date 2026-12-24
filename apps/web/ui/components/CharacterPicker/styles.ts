import styled from "@emotion/styled";
import { panelQueries, pickerColumns } from "../../styles/contracts";
import { panel, scrollBody } from "../../styles/mixins";
import { spacing, typography } from "../../styles/tokens";

export const Picker = styled.div({
  minHeight: 0,
  display: "grid",
  container: "picker / size",
  gridTemplateRows: "minmax(0, 1fr)",
});

// 容器查询只能作用于容器的后代，因此列定义放在子元素上。
export const Layout = styled.div({
  minWidth: 0,
  minHeight: 0,
  display: "grid",
  gridTemplateColumns: `minmax(${pickerColumns.list}px, 1fr) clamp(${pickerColumns.detail}px, 34%, 360px)`,
  gridTemplateRows: "minmax(0, 1fr)",
  gap: pickerColumns.gap,
  "&[data-paginated=true]": { gridTemplateColumns: "minmax(0, 1fr)" },
});

export const Choices = styled.div({
  minWidth: 0,
  minHeight: 0,
  display: "flex",
  flexDirection: "column",
  gap: spacing.regular,
  [panelQueries.pickerCompactHeight]: { gap: spacing.sm },
});

export const Cards = styled.section(scrollBody, {
  display: "grid",
  gridTemplateColumns: "repeat(auto-fill, minmax(min(100%, 122px), 1fr))",
  alignContent: "start",
  gap: "0.65rem",
  padding: spacing.xs,
});

export const Card = styled.button({
  minHeight: 90,
  padding: "0.55rem",
  display: "grid",
  alignContent: "start",
  justifyItems: "start",
  textAlign: "left",
  gap: spacing.xs,
  background:
    "linear-gradient(155deg, color-mix(in srgb, var(--element) 19%, var(--character-shade)), var(--character-shade) 76%)",
  img: { width: 20, height: 20, pointerEvents: "none" },
  span: { fontSize: typography.size.label, color: "var(--text-muted)" },
  "&[draggable=true]": { cursor: "grab" },
  "&[draggable=true]:active": { cursor: "grabbing" },
  "&[data-assigned=true]": { opacity: 0.65 },
  "&[aria-pressed=true]": {
    borderColor: "var(--accent)",
    boxShadow: "inset 0 0 0 1px var(--accent)",
  },
});

const compactDetail = { padding: spacing.sm, gap: spacing.xs };
const compactTitle = {
  display: "flex",
  alignItems: "center",
  flexWrap: "wrap",
  columnGap: spacing.sm,
} as const;

export const Actions = styled.div({
  flexShrink: 0,
  display: "grid",
  gridTemplateColumns: "auto minmax(0, 1fr)",
  gap: spacing.sm,
  "@media (pointer: coarse)": { "> button": { minHeight: 44 } },
});

export const ConfirmBar = styled.div({
  flexShrink: 0,
  display: "grid",
  "@media (pointer: coarse)": { "> button": { minHeight: 44 } },
});

export const Detail = styled.aside(panel, {
  minWidth: 0,
  minHeight: 0,
  alignSelf: "start",
  maxHeight: "100%",
  "&[data-paginated=true]": { alignSelf: "stretch" },
  display: "flex",
  flexDirection: "column",
  gap: spacing.regular,
  borderTopColor: "var(--accent)",
  "> button": { flexShrink: 0 },
  "@media (pointer: coarse)": {
    ...compactDetail,
    "> button": { minHeight: 44 },
  },
  [panelQueries.pickerCompactHeight]: { padding: 6, gap: 2 },
});

export const DetailTitle = styled.div({
  display: "grid",
  flexShrink: 0,
  justifyItems: "start",
  gap: spacing.xs,
  img: { width: 24, height: 24 },
  strong: { fontSize: typography.size.heading },
  span: { color: "var(--text-muted)", fontSize: typography.size.detail },
  [panelQueries.pickerCompactHeight]: {
    ...compactTitle,
    img: { width: 18, height: 18 },
    strong: { fontSize: typography.size.body },
    span: { fontSize: typography.size.label },
  },
  "@media (pointer: coarse)": compactTitle,
});

export const Skills = styled.div(scrollBody);

export const Assignment = styled.div({
  flexShrink: 0,
  display: "grid",
  gap: spacing.compact,
  justifyItems: "center",
  paddingBlock: "0.7rem",
  borderTop: "1px solid var(--border)",
  p: { fontSize: typography.size.detail, textAlign: "center" },
  [panelQueries.pickerCompactHeight]: {
    paddingBlock: spacing.xs,
    p: {
      fontSize: typography.size.label,
      // 短容器把说明交给读屏器，给角色列表留出至少一行卡片。
      position: "absolute",
      width: 1,
      height: 1,
      overflow: "hidden",
      clipPath: "inset(50%)",
    },
  },
});

export const Slots = styled.div({
  width: "100%",
  display: "grid",
  gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 155px), 1fr))",
  gap: "0.65rem",
  [panelQueries.pickerCompactHeight]: {
    gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 120px), 1fr))",
    gap: spacing.compact,
  },
});

export const Slot = styled.div({
  display: "grid",
  gridTemplateColumns: "minmax(0, 1fr) auto",
  gap: spacing.xs,
});

export const DropTarget = styled.button({
  width: "100%",
  minHeight: 132,
  display: "grid",
  placeContent: "center",
  justifyItems: "center",
  gap: "0.25rem",
  padding: spacing.compact,
  border: "1px dashed var(--control-border)",
  background: "var(--inset)",
  color: "var(--text-muted)",
  img: { width: 18, height: 18, pointerEvents: "none" },
  span: { fontSize: typography.size.label },
  "&[data-filled=true]": {
    color: "var(--text)",
    border: "1px solid var(--accent)",
    background: "var(--selection)",
    cursor: "grab",
    "> strong:first-of-type": { color: "var(--accent)" },
  },
  "@media (pointer: coarse)": {
    minHeight: 48,
    display: "flex",
    flexWrap: "wrap",
    alignContent: "center",
    alignItems: "center",
    justifyContent: "center",
    gap: "0.15rem 0.6rem",
    padding: spacing.xs,
    span: { display: "none" },
  },
});

export const Remove = styled.button({
  minWidth: 36,
  minHeight: 36,
  display: "inline-flex",
  alignItems: "center",
  justifyContent: "center",
  padding: 0,
  "@media (pointer: coarse)": { minWidth: 44, minHeight: 44 },
});
