import styled from "@emotion/styled";
import type { ComponentProps } from "react";
import { dialogLayout, scrollBody } from "../styles/mixins";
import { radius, spacing, typography } from "../styles/tokens";

type PanelProps = Omit<ComponentProps<"dialog">, "style"> & {
  layout: Parameters<typeof dialogLayout>[0];
  density?: "regular" | "compact";
};

// 外沿留白只由弹窗提供，内部滚动区和容器查询不需要重复计算。
export function Panel({ layout, density = "regular", ...props }: PanelProps) {
  return (
    <dialog
      {...props}
      css={{
        ...dialogLayout(layout),
        background: "var(--panel)",
        color: "var(--text)",
        border: "1px solid var(--border)",
        borderRadius: radius["3xl"],
        padding: density === "compact" ? spacing.md : 20,
        "@media (pointer: coarse)": { padding: spacing.md },
        "&[open]": {
          display: "flex",
          flexDirection: "column",
          gap: spacing.md,
        },
        "&::backdrop": { background: "var(--scrim)" },
      }}
    />
  );
}

export const PanelHeader = styled.header({
  flexShrink: 0,
  display: "flex",
  alignItems: "center",
  justifyContent: "space-between",
  gap: spacing.sm,
  fontSize: "1.25rem",
  fontWeight: typography.weight.bold,
  "h2, strong": { fontSize: "inherit", fontWeight: "inherit" },
});

export const PanelBody = styled.div({
  minHeight: 0,
  minWidth: 0,
  flex: "1 1 auto",
});

export const PanelScrollBody = styled(PanelBody)(scrollBody);

export const PanelFooter = styled.footer({
  display: "flex",
  flexWrap: "wrap",
  justifyContent: "flex-end",
  gap: spacing.md,
});
