import { type CSSObject, css } from "@emotion/react";
import { CircleQuestionMark } from "lucide-react";
import { useId, useLayoutEffect, useRef, useState } from "react";
import type { ExactProps } from "../../exactProps";
import { observeAnchor } from "../../layout/observeAnchor";
import { panelQueries } from "../../styles/contracts";
import { floatingWidth } from "../../styles/mixins";
import { ButtonIcon } from "../Button";

const largeTrigger = {
  width: 44,
  height: 44,
  "& > svg": { width: 24, height: 24 },
};
const largeText = { fontSize: "1.0625rem" };
const trigger = css({
  display: "inline-flex",
  alignItems: "center",
  justifyContent: "center",
  flexShrink: 0,
  // 扩大触控区域，保留原来的行高，避免挤占矮屏选角器的正文。
  "@media (pointer: coarse)": { ...largeTrigger, marginBlock: -4 },
  [panelQueries.settingsCompactWidth]: largeTrigger,
  width: 36,
  height: 36,
  padding: 0,
  marginRight: "auto",
  background: "transparent",
  border: 0,
  color: "var(--text-muted)",
  "&:hover, &[aria-expanded=true]": { color: "var(--accent)" },
});
// 顶层提示仍继承父级的排版，必须独立限制宽度并允许长文本断行。
type BubbleStyle = CSSObject & {
  maxInlineSize: string;
  whiteSpace: "normal";
  overflowWrap: "anywhere";
};
const bubble = css({
  position: "fixed",
  inset: 0,
  margin: "auto",
  width: "max-content",
  maxInlineSize: floatingWidth(320, 12),
  whiteSpace: "normal",
  overflowWrap: "anywhere",
  padding: "10px 14px",
  border: "1px solid var(--control-border)",
  borderRadius: 10,
  background: "var(--panel)",
  color: "var(--text)",
  fontSize: 15,
  "@media (pointer: coarse)": largeText,
  [panelQueries.settingsCompactWidth]: largeText,
  fontWeight: 400,
  lineHeight: 1.6,
  boxShadow: "0 6px 22px var(--shadow-strong)",
  pointerEvents: "none",
} satisfies BubbleStyle);

function positionTip(button: HTMLButtonElement, node: HTMLSpanElement) {
  // 顶层浮层继承了选角面板的 zoom，却不再随舞台缩放。
  node.style.zoom = String(1 / (button.currentCSSZoom || 1));
  // 在浏览器坐标中定位，保留舞台对顶层元素的旋转补偿。
  node.style.translate = "none";
  const box = node.getBoundingClientRect();
  const anchor = button.getBoundingClientRect();
  const rotated = button.closest('[data-rotated="true"]');
  let x: number;
  let y: number;
  if (rotated) {
    x =
      anchor.left >= box.width + 14
        ? anchor.left - box.width - 6
        : anchor.right + 6;
    y = anchor.top + (anchor.height - box.height) / 2;
  } else {
    x = anchor.left + (anchor.width - box.width) / 2;
    y =
      anchor.bottom + box.height + 14 <= innerHeight
        ? anchor.bottom + 6
        : anchor.top - box.height - 6;
  }
  const left = Math.max(8, Math.min(x, window.innerWidth - box.width - 8));
  const top = Math.max(8, Math.min(y, window.innerHeight - box.height - 8));
  node.style.translate = `${left - box.left}px ${top - box.top}px`;
}

type HelpTipProps = { label: string; text: string; id?: string };

export function HelpTip<P>({
  label,
  text,
  id: providedId,
}: ExactProps<HelpTipProps, P>) {
  const generatedId = useId();
  const id = providedId ?? generatedId;
  const tip = useRef<HTMLSpanElement>(null);
  const pinned = useRef(false);
  const [open, setOpen] = useState(false);

  const triggerRef = useRef<HTMLButtonElement>(null);
  useLayoutEffect(() => {
    if (open && triggerRef.current && tip.current)
      return observeAnchor(triggerRef.current, tip.current, positionTip);
  }, [open]);
  function show(button: HTMLButtonElement) {
    const node = tip.current;
    if (!node) return;
    node.showPopover();
    positionTip(button, node);
  }
  return (
    <>
      <button
        type="button"
        ref={triggerRef}
        css={trigger}
        aria-label={label}
        aria-describedby={id}
        aria-expanded={open}
        popoverTarget={id}
        onPointerEnter={(e) => {
          if (e.pointerType === "mouse") show(e.currentTarget);
        }}
        onPointerLeave={() => {
          if (!pinned.current) tip.current?.hidePopover();
        }}
        onFocus={(e) => {
          if (e.currentTarget.matches(":focus-visible")) show(e.currentTarget);
        }}
        onBlur={() => tip.current?.hidePopover()}
        onClick={(e) => {
          e.preventDefault();
          if (pinned.current) {
            tip.current?.hidePopover();
            return;
          }
          pinned.current = true;
          show(e.currentTarget);
        }}
      >
        <ButtonIcon icon={CircleQuestionMark} size="control" />
      </button>
      <span
        ref={tip}
        id={id}
        css={bubble}
        role="tooltip"
        popover="auto"
        onToggle={(e) => {
          const visible = e.currentTarget.matches(":popover-open");
          if (!visible) pinned.current = false;
          setOpen(visible);
        }}
      >
        {text}
      </span>
    </>
  );
}
