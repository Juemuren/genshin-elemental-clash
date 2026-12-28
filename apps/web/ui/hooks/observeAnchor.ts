import { observeLayout } from "./observeLayout";

// 顶层浮层不跟随舞台变换，舞台旋转时即使逻辑宽高不变也要重新定位。
export function observeAnchor(
  button: HTMLButtonElement,
  popup: HTMLSpanElement,
  position: (button: HTMLButtonElement, popup: HTMLSpanElement) => void,
) {
  const update = () => {
    if (popup.matches(":popover-open")) position(button, popup);
  };
  const stage = button.closest("[data-rotated]");
  const observer = new MutationObserver(update);
  if (stage)
    observer.observe(stage, {
      attributes: true,
      attributeFilter: ["data-rotated", "style"],
    });
  const stop = observeLayout(update, button, popup, document.documentElement);
  function onScroll(event: Event) {
    if (event.target !== popup) update();
  }
  document.addEventListener("scroll", onScroll, true);
  return () => {
    stop();
    observer.disconnect();
    document.removeEventListener("scroll", onScroll, true);
  };
}
