import { type ComponentProps, useLayoutEffect, useRef } from "react";
import { useControls } from "../../../shared/input/controls";
import { Button } from "../../../shared/ui/Button";
import { DrawButton } from "../styles";
import type { Detail, DetailBinding } from "../useDetails";

// 鼠标、触屏和原生焦点沿用详情浮层。游戏光标不移动 DOM 焦点，单独保留预览，悬停结束后恢复。
export function OptionButton({
  cursor,
  preview,
  inspect,
  onPreview,
  draw,
  ...props
}: ComponentProps<typeof Button> & {
  cursor: boolean;
  preview: string;
  inspect: DetailBinding;
  onPreview: (detail?: Detail) => void;
  draw?: boolean;
}) {
  const { navigating } = useControls();
  const ref = useRef<HTMLButtonElement>(null);
  useLayoutEffect(() => {
    if (!navigating || !cursor || !ref.current) return;
    onPreview({ anchor: ref.current, text: preview, placement: "controls" });
    return () => onPreview();
  }, [navigating, cursor, preview, onPreview]);
  const { ref: bind, ...handlers } = inspect({
    text: preview,
    placement: "controls",
  });
  const Control = draw ? DrawButton : Button;
  return (
    <Control
      {...props}
      ref={(node) => {
        ref.current = node;
        return bind(node);
      }}
      data-cursor={cursor}
      aria-description={preview}
      {...handlers}
    />
  );
}
