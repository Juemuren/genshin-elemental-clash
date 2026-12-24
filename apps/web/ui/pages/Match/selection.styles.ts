import styled from "@emotion/styled";
import { stageZoom } from "../../styles/mixins";
import { spacing } from "../../styles/tokens";

export const Selection = styled.section({
  padding: "30px 32px",
  minHeight: 0,
  overflow: "clip",
  display: "grid",
  gridTemplateRows: "auto minmax(0, 1fr) auto",
  gap: "1.5rem",
  background:
    "radial-gradient(ellipse at top, var(--arena-glow), var(--canvas) 78%)",
  header: { display: "grid", gap: spacing.compact },
  "@media (pointer: coarse)": {
    // 舞台内的选角需要抵消缩放，顶层训练弹窗已经按逻辑视口排版。
    "--picker-zoom": stageZoom,
    padding: spacing.regular,
    gap: spacing.sm,
    header: {
      display: "flex",
      alignItems: "center",
      justifyContent: "space-between",
    },
  },
});
