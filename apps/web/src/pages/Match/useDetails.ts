import type { FocusEvent, MouseEvent, PointerEvent, ReactElement } from "react";
import { useEffect, useRef, useState } from "react";
import { registerItem } from "../../shared/input/item";

export type DetailContent = {
  text: string | ReactElement;
  header?: ReactElement;
  placement?: "controls";
};
export type Detail = DetailContent & { anchor: HTMLElement };

export function useDetails() {
  const [detail, setDetail] = useState<Detail>();
  const press = useRef<{ timer: number; x: number; y: number }>(null);
  const held = useRef(false);
  const expires = useRef<number>(undefined);

  function stopPress() {
    if (press.current) window.clearTimeout(press.current.timer);
    press.current = null;
  }

  function clear() {
    stopPress();
    window.clearTimeout(expires.current);
    setDetail(undefined);
  }

  useEffect(
    () => () => {
      window.clearTimeout(press.current?.timer);
      window.clearTimeout(expires.current);
    },
    [],
  );

  function bind(
    content: string | DetailContent,
    tap = false,
    accept?: () => void,
  ) {
    const detailContent: DetailContent =
      typeof content === "string" ? { text: content } : content;
    return {
      "data-inspect": "",
      ref(node: HTMLElement | null) {
        if (!node) return;
        return registerItem(node, {
          details: () => setDetail({ ...detailContent, anchor: node }),
          close: clear,
          accept,
        });
      },
      onPointerEnter(event: PointerEvent<HTMLElement>) {
        if (event.pointerType === "mouse")
          setDetail({ ...detailContent, anchor: event.currentTarget });
      },
      onPointerLeave(event: PointerEvent<HTMLElement>) {
        if (event.pointerType === "mouse") setDetail(undefined);
      },
      onFocus(event: FocusEvent<HTMLElement>) {
        if (event.currentTarget.matches(":focus-visible:not([data-nav-focus])"))
          setDetail({ ...detailContent, anchor: event.currentTarget });
      },
      onPointerUp(event: PointerEvent<HTMLElement>) {
        if (tap && event.pointerType === "touch" && !held.current)
          setDetail({ ...detailContent, anchor: event.currentTarget });
      },
      onBlur() {
        if (!held.current) setDetail(undefined);
      },
      onPointerDown(event: PointerEvent<HTMLElement>) {
        if (event.pointerType !== "touch" || !event.isPrimary) return;
        const anchor = event.currentTarget;
        press.current = {
          x: event.clientX,
          y: event.clientY,
          timer: window.setTimeout(() => {
            held.current = true;
            setDetail({ ...detailContent, anchor });
            expires.current = window.setTimeout(
              () => setDetail(undefined),
              6000,
            );
          }, 450),
        };
      },
      onContextMenu(event: MouseEvent<HTMLElement>) {
        if (held.current || press.current) event.preventDefault();
      },
    };
  }

  return {
    bind,
    show(content: string | DetailContent, anchor: HTMLElement) {
      clear();
      setDetail({
        ...(typeof content === "string" ? { text: content } : content),
        anchor,
      });
    },
    detail,
    clear,
    handlers: {
      onPointerDownCapture(event: PointerEvent) {
        held.current = false;
        if (event.pointerType === "touch") clear();
      },
      onPointerMoveCapture(event: PointerEvent) {
        if (
          press.current &&
          Math.hypot(
            event.clientX - press.current.x,
            event.clientY - press.current.y,
          ) >= 7
        )
          stopPress();
      },
      onPointerUpCapture: stopPress,
      onPointerCancelCapture: stopPress,
      onClickCapture(event: MouseEvent) {
        if (held.current) {
          held.current = false;
          event.stopPropagation();
        }
      },
    },
  };
}

export type DetailBinding = ReturnType<typeof useDetails>["bind"];
