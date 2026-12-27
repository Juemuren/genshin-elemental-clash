import { css } from "@emotion/react";
import styled from "@emotion/styled";
import { type LucideIcon, X } from "lucide-react";
import type { ComponentProps } from "react";
import { iconSize, iconStroke, typography } from "../../styles/tokens";

const primary = css({
  background: "var(--accent)",
  color: "var(--text-inverse)",
  borderColor: "var(--accent)",
  fontWeight: typography.weight.semibold,
});

const danger = css({
  background: "var(--danger-surface)",
  color: "var(--danger)",
  borderColor: "var(--danger-border)",
  "&:hover:not(:disabled)": {
    background: "var(--danger-hover)",
    borderColor: "var(--danger-border)",
  },
});

export const Button = styled.button<{ variant?: "primary" | "danger" }>(
  ({ variant }) => variant && { primary, danger }[variant],
);

export function ButtonIcon({
  icon: Icon,
  size = "inline",
}: {
  icon: LucideIcon;
  size?: keyof typeof iconSize;
}) {
  return (
    <Icon
      aria-hidden="true"
      size={iconSize[size]}
      strokeWidth={size === "menu" ? iconStroke.menu : iconStroke.regular}
      css={{
        verticalAlign: "middle",
        marginRight: (
          { menu: 12, inline: 6, control: 0 } satisfies Record<
            keyof typeof iconSize,
            number
          >
        )[size],
        pointerEvents: "none",
      }}
    />
  );
}
export function IconButton({
  icon,
  label,
  ...props
}: Omit<ComponentProps<typeof Button>, "children" | "aria-label" | "title"> & {
  icon: LucideIcon;
  label: string;
}) {
  return (
    <Button
      {...props}
      aria-label={label}
      title={label}
      css={{
        display: "inline-flex",
        alignItems: "center",
        justifyContent: "center",
        minWidth: 36,
        minHeight: 36,
        padding: 6,
        flexShrink: 0,
      }}
    >
      <ButtonIcon icon={icon} size="control" />
      <span data-key-slot="" />
    </Button>
  );
}

const closeStyle = css({
  background: "transparent",
  border: 0,
  "&:hover": { color: "var(--accent)" },
});

export function CloseButton(
  props: Pick<ComponentProps<typeof IconButton>, "label" | "onClick" | "ref">,
) {
  return <IconButton type="button" icon={X} css={closeStyle} {...props} />;
}
