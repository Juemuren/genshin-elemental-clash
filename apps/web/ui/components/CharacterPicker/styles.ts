import styled from "@emotion/styled";
import { panelQueries, pickerColumns } from "../../styles/contracts";
import { scrollBody } from "../../styles/mixins";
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
  columnGap: pickerColumns.gap,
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
  "&:disabled": { opacity: 0.38, filter: "grayscale(1)" },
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
  gridColumn: "1 / -1",
  display: "flex",
  flexWrap: "wrap",
  alignItems: "center",
  gap: spacing.sm,
  marginTop: spacing.sm,
  paddingTop: spacing.sm,
  borderTop: "1px solid var(--border)",
  "> button:last-child": { marginLeft: "auto", minWidth: 128 },
  "@media (pointer: coarse)": { "> button": { minHeight: 44 } },
  [panelQueries.pickerCompactHeight]: { marginTop: 2, paddingTop: 2 },
});

export const Detail = styled.aside({
  padding: "1rem",
  minWidth: 0,
  minHeight: 0,
  alignSelf: "start",
  maxHeight: "100%",
  "&[data-paginated=true]": { alignSelf: "stretch" },
  display: "flex",
  flexDirection: "column",
  gap: spacing.regular,
  "&[data-paginated=false]": { borderInlineStart: "1px solid var(--border)" },

  "@media (pointer: coarse)": {
    ...compactDetail,
    "> button": { minHeight: 44 },
  },
  [panelQueries.pickerCompactHeight]: { padding: "2px 6px", gap: 2 },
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

export const Slots = styled.div({
  flex: "1 1 320px",
  minWidth: 0,
  maxWidth: 640,
  display: "grid",
  gridTemplateColumns: "minmax(0,1fr) auto minmax(0,1fr)",
  gap: spacing.xs,
});
export const Slot = styled.div({
  display: "flex",
  minWidth: 0,
  background: "var(--inset)",
  border: "1px dashed var(--control-border)",
  borderRadius: 10,
  "&[data-filled=true]": {
    border: "1px solid var(--accent)",
    background: "var(--selection)",
  },
});
export const DropTarget = styled.button({
  flex: 1,
  minWidth: 0,
  minHeight: 48,
  display: "flex",
  alignItems: "center",
  justifyContent: "center",
  flexWrap: "wrap",
  gap: "0 6px",
  padding: 2,
  background: "transparent",
  borderColor: "transparent",
  strong: { color: "var(--text-muted)", fontSize: typography.size.label },
  span: {
    maxWidth: "100%",
    whiteSpace: "nowrap",
    overflow: "hidden",
    textOverflow: "ellipsis",
  },
  "&[draggable=true]": { cursor: "grab", strong: { color: "var(--accent)" } },
});
export const Swap = styled.button({
  alignSelf: "center",
  width: 44,
  height: 44,
  display: "grid",
  placeItems: "center",
  padding: 0,
  borderRadius: "50%",
});
export const Remove = styled.button({
  width: 44,
  flexShrink: 0,
  display: "grid",
  placeItems: "center",
  padding: 0,
  background: "transparent",
  borderColor: "transparent",
  color: "var(--text-muted)",
});
