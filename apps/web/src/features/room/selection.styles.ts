import styled from "@emotion/styled";
import { stageZoom } from "../../shared/styles/mixins";
import { spacing, typography } from "../../shared/styles/tokens";

export const Selection = styled.section({
  // 舞台内的选角整页按屏幕尺寸排版，顶层训练弹窗已经按逻辑视口排版。
  zoom: stageZoom,
  padding: "30px 32px",
  minHeight: 0,
  overflow: "clip",
  display: "flex",
  flexDirection: "column",
  gap: "1.5rem",
  background:
    "radial-gradient(ellipse at top, var(--arena-glow), var(--canvas) 78%)",
  h1: { display: "flex", alignItems: "center" },
  header: { display: "grid", gap: spacing.compact, flexShrink: 0 },
  "> div, > section": { flex: 1, minHeight: 0 },
  "@media (pointer: coarse)": {
    padding: "4px 12px",
    gap: spacing.xs,
    header: {
      display: "flex",
      alignItems: "center",
      justifyContent: "space-between",
      gap: spacing.sm,
      h1: { fontSize: typography.size.heading },
      p: {
        fontSize: typography.size.detail,
        lineHeight: typography.lineHeight.compact,
      },
    },
  },
});
