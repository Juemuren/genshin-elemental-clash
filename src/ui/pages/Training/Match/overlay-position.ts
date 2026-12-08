type Box = { left: number; top: number; width: number; height: number };

export function localBox(element: HTMLElement, container: HTMLElement): Box {
  const bounds = element.getBoundingClientRect();
  const frame = container.getBoundingClientRect();
  const rotated = Boolean(container.closest('[data-rotated="true"]'));
  const scale = (rotated ? frame.height : frame.width) / container.offsetWidth;
  return rotated
    ? {
        left: (bounds.top - frame.top) / scale,
        top: (frame.right - bounds.right) / scale,
        width: bounds.height / scale,
        height: bounds.width / scale,
      }
    : {
        left: (bounds.left - frame.left) / scale,
        top: (bounds.top - frame.top) / scale,
        width: bounds.width / scale,
        height: bounds.height / scale,
      };
}

export type Detail = { text: string; anchor: HTMLElement; pinned: boolean };
export type ShowDetails = (
  text?: string,
  anchor?: HTMLElement,
  pinned?: boolean,
) => void;

export function detailEvents(text: string, show: ShowDetails) {
  return {
    onPointerEnter: (event: React.PointerEvent<HTMLElement>) => {
      if (event.pointerType === "mouse") show(text, event.currentTarget);
    },
    onPointerLeave: () => show(),
    onFocus: (event: React.FocusEvent<HTMLElement>) => {
      if (event.currentTarget.matches(":focus-visible"))
        show(text, event.currentTarget);
    },
    onBlur: () => show(),
    onContextMenu: (event: React.MouseEvent<HTMLElement>) => {
      event.preventDefault();
      show(text, event.currentTarget, true);
    },
  };
}
