import { css } from "@emotion/react";
import { CircleQuestionMark } from "lucide-react";
import { useId, useRef, useState } from "react";
import { floatingWidth } from "../../styles/mixins";
import { ButtonIcon } from "../Button";

const trigger = css({
  display: "inline-flex",
  alignItems: "center",
  justifyContent: "center",
  flexShrink: 0,
  width: 36,
  height: 36,
  padding: 0,
  marginRight: "auto",
  background: "transparent",
  border: 0,
  color: "var(--text-muted)",
  "&:hover, &[aria-expanded=true]": { color: "var(--accent)" },
});
const bubble = css({
  position: "fixed",
  inset: 0,
  margin: "auto",
  width: "max-content",
  maxInlineSize: floatingWidth(320, 12),
  padding: "10px 14px",
  border: "1px solid var(--control-border)",
  borderRadius: 10,
  background: "var(--panel)",
  color: "var(--text)",
  fontSize: 15,
  fontWeight: 400,
  lineHeight: 1.6,
  boxShadow: "0 6px 22px var(--shadow-strong)",
  pointerEvents: "none",
});

export function HelpTip({
  label,
  text,
  id: providedId,
}: {
  label: string;
  text: string;
  id?: string;
}) {
  const generatedId = useId();
  const id = providedId ?? generatedId;
  const tip = useRef<HTMLSpanElement>(null);
  const pinned = useRef(false);
  const [open, setOpen] = useState(false);

  function show(button: HTMLButtonElement) {
    const node = tip.current;
    if (!node) return;
    node.showPopover();
    // 在浏览器坐标中定位，保留舞台对顶层元素的旋转补偿。
    node.style.translate = "none";
    const box = node.getBoundingClientRect();
    const anchor = button.getBoundingClientRect();
    const rotated = button.closest('[data-rotated="true"]');
    const x = rotated
      ? anchor.left - box.width - 6
      : anchor.left + (anchor.width - box.width) / 2;
    let y: number;
    if (rotated) {
      y = anchor.top + (anchor.height - box.height) / 2;
    } else if (anchor.bottom + box.height + 14 <= window.innerHeight) {
      y = anchor.bottom + 6;
    } else {
      y = anchor.top - box.height - 6;
    }
    const left = Math.max(8, Math.min(x, window.innerWidth - box.width - 8));
    const top = Math.max(8, Math.min(y, window.innerHeight - box.height - 8));
    node.style.translate = `${left - box.left}px ${top - box.top}px`;
  }
  return (
    <>
      <button
        type="button"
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
