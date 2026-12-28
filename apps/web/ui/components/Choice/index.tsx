import { css } from "@emotion/react";
import { Check, ChevronDown, ChevronRight } from "lucide-react";
import {
  type ComponentProps,
  type ReactElement,
  useId,
  useLayoutEffect,
  useRef,
  useState,
} from "react";

import { observeLayout } from "../../hooks/observeLayout";
import type { ExactProps } from "../../styles/choiceField";
import { panelQueries } from "../../styles/contracts";
import { choiceMenu } from "../../styles/mixins";

const largeItems = { "& > button": { minHeight: 50, fontSize: "1.125rem" } };
const list = css(choiceMenu("viewport"), {
  "@media (pointer: coarse)": largeItems,
  [panelQueries.settingsCompactWidth]: largeItems,
  margin: "auto",
  inset: 0,
  position: "fixed",
  "&::backdrop": { background: "var(--shadow-strong)" },
});
export type ChoicePlacement = "anchor" | "center";

function anchorMenu(button: HTMLButtonElement, menu: HTMLSpanElement) {
  const update = () => {
    const rotated = button.closest('[data-rotated="true"]');
    const rect = button.getBoundingClientRect();
    // 旋转后，逻辑下方对应屏幕左侧。顶层元素已由舞台统一旋转。
    const below = (rotated ? rect.left : innerHeight - rect.bottom) - 8;
    const above = (rotated ? innerWidth - rect.right : rect.top) - 8;
    const down = below >= menu.scrollHeight + 2 || below >= above;
    menu.style.maxHeight = `${Math.max(0, down ? below : above)}px`;
    menu.style.translate = "none";
    const box = menu.getBoundingClientRect();
    const start = rotated ? rect.top : rect.left;
    const width = rotated ? box.height : box.width;
    const limit = rotated ? innerHeight : innerWidth;
    const cross = Math.max(8, Math.min(start, limit - width - 8));
    const x = down ? rect.left - box.width : rect.right;
    const y = down ? rect.bottom : rect.top - box.height;
    menu.style.translate = `${(rotated ? x : cross) - box.left}px ${(rotated ? cross : y) - box.top}px`;
  };
  function onScroll(event: Event) {
    if (event.target !== menu) update();
  }
  const stop = observeLayout(update, button, menu);
  window.addEventListener("resize", update);
  document.addEventListener("scroll", onScroll, true);
  return () => {
    stop();
    window.removeEventListener("resize", update);
    document.removeEventListener("scroll", onScroll, true);
    menu.style.translate = "";
    menu.style.maxHeight = "";
  };
}

const placements = {
  anchor: anchorMenu,
  center: undefined,
} satisfies Record<ChoicePlacement, typeof anchorMenu | undefined>;

const hierarchy = css({
  '& > button[aria-level="2"]': { paddingLeft: 56 },
  "& [data-toggle]": {
    display: "grid",
    placeItems: "center",
    width: 44,
    minHeight: 44,
    flexShrink: 0,
  },
  "& [aria-expanded] > svg": { marginLeft: "auto" },
  "& > button[aria-expanded]": {
    padding: "0 12px 0 0",
    gap: 0,
    justifyContent: "flex-start",
  },
});

const trigger = css({
  textAlign: "center",
  minWidth: 0,
  overflow: "hidden",
  whiteSpace: "nowrap",
  textOverflow: "ellipsis",
  "& > svg": { verticalAlign: "-0.15em", marginLeft: "0.2em" },
});

export function ChoiceContent({
  text,
  selected,
}: {
  text: string;
  selected: boolean;
}): readonly [label: string, mark: ReactElement] {
  // 两种状态都保留图标占位，避免选中时文字移动。
  return [
    text,
    <Check
      key="mark"
      size={18}
      aria-hidden="true"
      visibility={selected ? "visible" : "hidden"}
    />,
  ];
}

type ChoiceProps<T extends string | number> = {
  placement?: ChoicePlacement;
  label: string;
  options: readonly (readonly [T, string, NoInfer<T>?])[];
  value: NoInfer<T>;
  onChange: (value: NoInfer<T>) => void;
  disabled?: boolean;
};

export function Choice<const T extends string | number, P>({
  placement = "center",
  label,
  options,
  value,
  onChange,
  disabled,
}: ExactProps<ChoiceProps<T>, P>) {
  const id = useId();
  const button = useRef<HTMLButtonElement>(null);
  const popup = useRef<HTMLSpanElement>(null);
  const [open, setOpen] = useState(false);
  useLayoutEffect(() => {
    if (open && button.current && popup.current)
      return placements[placement]?.(button.current, popup.current);
  }, [open, placement]);
  const selected = options.findIndex(([key]) => key === value);
  const tree = options.some(([, , parent]) => parent !== undefined);
  const [expanded, setExpanded] = useState<ReadonlySet<T>>(new Set());
  function toggle(key: T) {
    const next = new Set(expanded);
    if (!next.delete(key)) next.add(key);
    setExpanded(next);
  }
  const selectedParent = options[selected]?.[2];
  const focusIndex =
    selectedParent !== undefined && !expanded.has(selectedParent)
      ? options.findIndex(([key]) => key === selectedParent)
      : Math.max(selected, 0);
  function close() {
    popup.current?.hidePopover();
    button.current?.focus();
  }
  const menu: ComponentProps<"span"> = {
    id,
    ref: popup,

    "aria-label": label,
    popover: "auto",
    // 等待 toggle 后测量，避免贴边菜单先在屏幕中央闪现。
    style: { opacity: open ? 1 : 0 },
    onToggle: (e) => {
      const visible = e.currentTarget.matches(":popover-open");
      setOpen(visible);
      // toggle 异步派发，不能覆盖用户在菜单内已移动的焦点。
      if (visible && !e.currentTarget.contains(document.activeElement))
        e.currentTarget.querySelector<HTMLElement>('[tabindex="0"]')?.focus();
    },
    onKeyDown: (e) => {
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
        e.currentTarget.querySelectorAll<HTMLElement>("button"),
      );
      const index =
        e.target instanceof HTMLElement ? items.indexOf(e.target) : -1;
      switch (e.key) {
        case "ArrowRight":
        case "ArrowLeft": {
          if (!tree) return;
          const item = items[index];
          if (!item) return;
          const right = e.key === "ArrowRight";
          if (item.hasAttribute("aria-expanded")) {
            if (item.ariaExpanded !== String(right))
              item.querySelector<HTMLElement>("[data-toggle]")?.click();
            else if (right) items[index + 1]?.focus();
          } else if (!right && item.ariaLevel === "2") {
            items
              .slice(0, index)
              .findLast((row) => row.ariaLevel === "1")
              ?.focus();
          }
          break;
        }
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
    },
    children: options.map(([key, text, parent], i) => {
      if (parent !== undefined && !expanded.has(parent)) return null;
      const branch = tree && options[i + 1]?.[2] === key;
      const Chevron = expanded.has(key) ? ChevronDown : ChevronRight;
      const item: ComponentProps<"button"> = {
        type: "button",
        "aria-selected": i === selected,
        tabIndex: i === focusIndex ? 0 : -1,
        onClick: (event) => {
          if (
            event.target instanceof Element &&
            event.target.closest("[data-toggle]")
          ) {
            toggle(key);
            return;
          }
          close();
          onChange(key);
        },
      };
      const content = <ChoiceContent text={text} selected={i === selected} />;
      if (!tree)
        return (
          <button key={key} role="option" {...item}>
            {content}
          </button>
        );
      return (
        <button
          key={key}
          role="treeitem"
          aria-level={parent === undefined ? 1 : 2}
          aria-expanded={branch ? expanded.has(key) : undefined}
          {...item}
        >
          {branch && (
            <span data-toggle="" aria-hidden="true">
              <Chevron size={18} />
            </span>
          )}
          {content}
        </button>
      );
    }),
  };
  return (
    <>
      <button
        css={trigger}
        ref={button}
        type="button"
        role="combobox"
        aria-label={label}
        aria-controls={id}
        aria-haspopup={tree ? "tree" : "listbox"}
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
        <ChevronDown aria-hidden="true" size="1em" />
      </button>
      {tree ? (
        <span css={[list, hierarchy]} role="tree" {...menu} />
      ) : (
        <span css={list} role="listbox" {...menu} />
      )}
    </>
  );
}
