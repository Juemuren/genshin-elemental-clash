import { css } from "@emotion/react";
import { useId, useRef, useState } from "react";

const list = css({
  margin: "auto",
  inset: 0,
  position: "fixed",
  width: "min(320px, calc(var(--dialog-width, 100vw) - 32px))",
  maxHeight: "calc(var(--dialog-height, 100dvh) - 32px)",
  overflowY: "auto",
  overscrollBehavior: "contain",
  background: "var(--panel)",
  color: "var(--text)",
  border: "1px solid var(--control-border)",
  borderRadius: 12,
  padding: 8,
  "&::backdrop": { background: "var(--shadow-strong)" },
  '[role="option"]': {
    display: "block",
    width: "100%",
    padding: "12px",
    minHeight: 44,
    cursor: "pointer",
    borderRadius: 6,
    overflowWrap: "anywhere",
    "&:hover, &[aria-selected=true]": {
      background: "var(--selection)",
      color: "var(--accent)",
    },
  },
});
const trigger = css({
  minWidth: 0,
  overflow: "hidden",
  whiteSpace: "nowrap",
  textOverflow: "ellipsis",
  "&::after": { content: '" ▾"' },
});

export function Choice<const T extends string | number>({
  label,
  options,
  value,
  onChange,
  disabled,
}: {
  label: string;
  options: readonly (readonly [T, string])[];
  value: NoInfer<T>;
  onChange: (value: NoInfer<T>) => void;
  disabled?: boolean;
}) {
  const id = useId();
  const button = useRef<HTMLButtonElement>(null);
  const popup = useRef<HTMLSpanElement>(null);
  const [open, setOpen] = useState(false);
  const selected = options.findIndex(([key]) => key === value);
  function close() {
    popup.current?.hidePopover();
    button.current?.focus();
  }
  return (
    <>
      <button
        css={trigger}
        ref={button}
        type="button"
        role="combobox"
        aria-label={label}
        aria-controls={id}
        aria-expanded={open}
        disabled={disabled}
        popoverTarget={id}
        onKeyDown={(e) => {
          if (e.key === "ArrowDown" || e.key === "ArrowUp") {
            e.preventDefault();
            popup.current?.showPopover();
          }
        }}
      >
        {options[selected]?.[1]}
      </button>
      <span
        css={list}
        id={id}
        ref={popup}
        role="listbox"
        aria-label={label}
        popover="auto"
        onToggle={(e) => {
          const visible = e.currentTarget.matches(":popover-open");
          setOpen(visible);
          if (visible)
            e.currentTarget
              .querySelector<HTMLElement>('[tabindex="0"]')
              ?.focus();
        }}
        onKeyDown={(e) => {
          if (e.key === "Escape") {
            e.stopPropagation();
            e.preventDefault();
            close();
            return;
          }
          if (e.key === "Tab") {
            popup.current?.hidePopover();
            return;
          }
          const items = Array.from(
            e.currentTarget.querySelectorAll<HTMLElement>('[role="option"]'),
          );
          const index =
            e.target instanceof HTMLElement ? items.indexOf(e.target) : -1;
          switch (e.key) {
            case "ArrowDown":
              items.at((index + 1) % items.length)?.focus();
              break;
            case "ArrowUp":
              items.at(index - 1)?.focus();
              break;
            case "Home":
              items[0]?.focus();
              break;
            case "End":
              items.at(-1)?.focus();
              break;
            case "Enter":
            case " ":
              items[index]?.click();
              break;
            default:
              return;
          }
          e.preventDefault();
          e.stopPropagation();
        }}
      >
        {options.map(([key, text], i) => (
          <button
            type="button"
            key={key}
            role="option"
            aria-selected={i === selected}
            tabIndex={i === Math.max(selected, 0) ? 0 : -1}
            onClick={() => {
              close();
              onChange(key);
            }}
          >
            {text}
          </button>
        ))}
      </span>
    </>
  );
}
