import { css } from "@emotion/react";
import type { ComponentProps } from "react";
import type { ExactProps } from "../exactProps";
import { dialogLayout, scrollBody } from "../styles/mixins";
import { radius, spacing, typography } from "../styles/tokens";

const containers = {
  settings: { container: "settings / size" },
  training: { container: "training / size" },
  workbench: { container: "workbench / inline-size" },
  inline: { containerType: "inline-size" },
} as const;

type PanelProps = Pick<
  ComponentProps<"dialog">,
  "ref" | "children" | "onClose" | "onCancel" | "aria-label" | "aria-labelledby"
> & {
  container?: keyof typeof containers;
  layout: Parameters<typeof dialogLayout>[0];
  density?: "regular" | "compact";
};

// 外沿留白只由弹窗提供，内部滚动区和容器查询不需要重复计算。
export function Panel<P>({
  layout,
  container,
  density = "regular",
  ...props
}: ExactProps<PanelProps, P>) {
  return (
    <dialog
      {...props}
      css={{
        ...dialogLayout(layout),
        ...(container && containers[container]),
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

const header = css({
  flexShrink: 0,
  display: "flex",
  alignItems: "center",
  justifyContent: "space-between",
  gap: spacing.sm,
  fontSize: "1.25rem",
  fontWeight: typography.weight.bold,
  "h2, strong": { fontSize: "inherit", fontWeight: "inherit" },
});

const body = css({
  minHeight: 0,
  minWidth: 0,
  flex: "1 1 auto",
});

const footer = css({
  display: "flex",
  flexWrap: "wrap",
  justifyContent: "flex-end",
  gap: spacing.md,
});

type Content = { children: React.ReactNode };

export function PanelHeader<P>({ children }: ExactProps<Content, P>) {
  return <header css={header}>{children}</header>;
}

export function PanelBody<P>({ children }: ExactProps<Content, P>) {
  return (
    <div
      css={[
        body,
        {
          display: "grid",
          gridTemplateRows: "minmax(0,1fr)",
          gridTemplateColumns: "minmax(0,1fr)",
        },
      ]}
    >
      {children}
    </div>
  );
}

type ScrollProps = Content & {
  "data-scroll"?: "";
  "data-region"?: "about" | "preferences" | "rules";
  role?: "tabpanel";
  id?: string;
  "aria-labelledby"?: string;
  hidden?: boolean;
};
export function PanelScrollBody<P>(props: ExactProps<ScrollProps, P>) {
  return <div {...props} css={[body, scrollBody]} />;
}

export function PanelFooter<P>({ children }: ExactProps<Content, P>) {
  return (
    <footer data-hint-area="compact" css={footer}>
      {children}
    </footer>
  );
}
