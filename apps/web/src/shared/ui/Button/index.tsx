import { css } from "@emotion/react";
import { type LucideIcon, X } from "lucide-react";
import type { ComponentProps } from "react";
import type { ExactProps } from "../../exactProps";
import type { Command } from "../../input/controls";
import { panelQueries } from "../../styles/contracts";
import { stageSize, stageTouchSize } from "../../styles/mixins";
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

const variants = { primary, danger };
type ButtonProps = Pick<
  ComponentProps<"button">,
  | "ref"
  | "disabled"
  | "children"
  | "title"
  | "onClick"
  | "aria-label"
  | "aria-pressed"
  | "aria-haspopup"
  | "aria-describedby"
  | "aria-description"
  | "onPointerEnter"
  | "onPointerLeave"
  | "onFocus"
  | "onBlur"
  | "onPointerUp"
  | "onPointerDown"
  | "onContextMenu"
> & {
  type: "button" | "submit";
  variant?: keyof typeof variants;
  "data-hint-keys"?: Command;
  "data-cursor"?: boolean;
  "data-inspect"?: string;
  "data-start"?: "";
  "data-picker-confirm"?: "";
  "data-cancel"?: "";
};

export function Button<P>({ variant, ...props }: ExactProps<ButtonProps, P>) {
  return (
    <button {...props} data-text-button="" css={variant && variants[variant]} />
  );
}

type IconProps = { icon: LucideIcon; size?: keyof typeof iconSize };
export function ButtonIcon<P>({
  icon: Icon,
  size = "inline",
}: ExactProps<IconProps, P>) {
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

type CloseProps = {
  label: string;
  onClick: () => void;
  ref?: ComponentProps<"button">["ref"];
};
type IconButtonProps = Omit<CloseProps, "ref"> & {
  icon: LucideIcon;
  "aria-pressed"?: boolean;
  disabled?: boolean;
  hint?: Command;
  variant?: Exclude<keyof typeof iconVariants, "close">;
};

const largeClose = {
  width: 44,
  height: 44,
  padding: 0,
  "& > svg": { width: 24, height: 24 },
};
const handIconSize = stageSize({ base: 16, limit: 48, screenMin: 16 });
const iconVariants = {
  hand: {
    css: css({
      minWidth: stageTouchSize,
      minHeight: stageTouchSize,
      padding: 0,
      "& > svg": { width: handIconSize, height: handIconSize },
      background: "transparent",
      color: "var(--text-muted)",
      border: 0,
      "&:hover, &:focus-visible": {
        color: "var(--accent)",
        background: "transparent",
      },
      '&[aria-pressed="true"]': {
        color: "var(--accent)",
        "& > svg": { filter: "drop-shadow(0 0 4px currentColor)" },
      },
    }),
  },
  primary: { css: primary },
  pause: {
    "data-pause": true,
    css: css({
      color: "var(--text-inverse)",
      background: "var(--accent)",
      border: 0,
      "&:hover": { background: "var(--accent-hover)" },
    }),
  },
  return: { "data-return": true, css: danger },
  close: {
    css: css({
      background: "transparent",
      border: 0,
      "&:hover": { color: "var(--accent)" },
      "@media (pointer: coarse)": largeClose,
      [panelQueries.settingsCompactWidth]: largeClose,
    }),
  },
};

const iconLayout = css({
  display: "inline-flex",
  alignItems: "center",
  justifyContent: "center",
  minWidth: 36,
  minHeight: 36,
  padding: 6,
  flexShrink: 0,
});

function IconControl({
  icon,
  "aria-pressed": pressed,
  label,
  onClick,
  ref,
  disabled,
  hint,
  variant,
}: CloseProps &
  Pick<IconButtonProps, "icon" | "disabled" | "hint" | "aria-pressed"> & {
    variant?: keyof typeof iconVariants;
  }) {
  const { css: appearance, ...markers } = variant
    ? iconVariants[variant]
    : { css: undefined };
  return (
    <button
      type="button"
      ref={ref}
      title={label}
      aria-label={label}
      aria-pressed={pressed}
      onClick={onClick}
      disabled={disabled}
      data-icon-button=""
      data-hint-keys={hint}
      {...markers}
      css={[iconLayout, appearance]}
    >
      <ButtonIcon icon={icon} size="control" />
      <span data-key-slot="" />
    </button>
  );
}

export function IconButton<P>(props: ExactProps<IconButtonProps, P>) {
  return <IconControl {...props} />;
}

export function CloseButton<P>({
  label,
  onClick,
  ref,
}: ExactProps<CloseProps, P>) {
  return (
    <IconControl
      label={label}
      onClick={onClick}
      ref={ref}
      icon={X}
      variant="close"
    />
  );
}
