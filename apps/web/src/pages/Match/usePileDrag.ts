import { type PointerEvent, useEffect, useRef } from "react";
import { localPointer } from "./navigation/localPointer";

export function usePileDrag(
  start: () => void,
  drop: (id: number, index: number) => void,
) {
  const cancel = useRef<() => void>(() => {});
  const suppress = useRef(false);
  useEffect(() => () => cancel.current(), []);
  function begin(event: PointerEvent<HTMLDivElement>, id: number) {
    if (!event.isPrimary || event.button !== 0) return;
    cancel.current();
    suppress.current = false;
    const cell = event.currentTarget;
    const grid = cell.closest<HTMLDivElement>("[data-pile-grid]");
    const button = cell.querySelector("button");
    if (!grid || !button) return;
    const origin = localPointer(event, grid);
    const scroll = grid.scrollTop;
    const maxScroll = grid.scrollHeight - grid.clientHeight;
    const pointer = event.pointerId;
    let frame = 0;
    let target: HTMLElement | null = null;
    let latest: globalThis.PointerEvent = event.nativeEvent;
    function update() {
      if (!grid) return;
      const { x, y } = localPointer(latest, grid);
      let edge = 0;
      if (y < 32) edge = -1;
      else if (y > grid.clientHeight - 32) edge = 1;
      if (
        edge &&
        x >= 0 &&
        x <= grid.clientWidth &&
        y >= 0 &&
        y <= grid.clientHeight
      ) {
        const nextScroll = Math.max(
          0,
          Math.min(maxScroll, grid.scrollTop + edge * 9),
        );
        if (nextScroll !== grid.scrollTop) {
          grid.scrollTop = nextScroll;
          frame = requestAnimationFrame(update);
        }
      }
      cell.style.setProperty("--drag-x", `${x - origin.x}px`);
      cell.style.setProperty(
        "--drag-y",
        `${y - origin.y + grid.scrollTop - scroll}px`,
      );
      const hit = document
        .elementFromPoint(latest.clientX, latest.clientY)
        ?.closest<HTMLElement>("[data-pile-index]");
      const next =
        hit && grid.contains(hit)
          ? hit.querySelector<HTMLElement>("[data-pile-cell]")
          : null;
      if (target !== next) {
        target?.removeAttribute("data-target");
        target = next;
        target?.setAttribute("data-target", "true");
      }
    }
    function move(e: globalThis.PointerEvent) {
      if (e.pointerId !== pointer) return;
      if (!suppress.current) {
        if (
          Math.hypot(e.clientX - event.clientX, e.clientY - event.clientY) < 7
        )
          return;
        suppress.current = true;
        start();
        cell.dataset.dragging = "true";
      }
      latest = e;
      cancelAnimationFrame(frame);
      update();
    }
    function finish(e: globalThis.PointerEvent) {
      if (e.pointerId !== pointer) return;
      const index = target?.parentElement?.dataset.pileIndex;
      cancel.current();
      if (index !== undefined) drop(id, Number(index));
    }
    button.setPointerCapture(pointer);
    button.addEventListener("pointermove", move);
    button.addEventListener("pointerup", finish);
    button.addEventListener("lostpointercapture", cancelDrag);
    button.addEventListener("pointercancel", cancelDrag);
    function cancelDrag() {
      cancel.current();
    }
    cancel.current = () => {
      cancelAnimationFrame(frame);
      target?.removeAttribute("data-target");
      delete cell.dataset.dragging;
      cell.style.removeProperty("--drag-x");
      cell.style.removeProperty("--drag-y");
      button.removeEventListener("pointermove", move);
      button.removeEventListener("pointerup", finish);
      button.removeEventListener("lostpointercapture", cancelDrag);
      button.removeEventListener("pointercancel", cancelDrag);
      cancel.current = () => {};
    };
  }
  return { begin, suppress };
}
