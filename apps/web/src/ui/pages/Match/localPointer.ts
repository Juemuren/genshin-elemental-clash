export function localPointer(
  event: { clientX: number; clientY: number },
  surface: HTMLDivElement,
) {
  const bounds = surface.getBoundingClientRect();
  const rotated = Boolean(surface.closest('[data-rotated="true"]'));
  const scale = (rotated ? bounds.height : bounds.width) / surface.offsetWidth;
  return rotated
    ? {
        x: (event.clientY - bounds.top) / scale,
        y: (bounds.right - event.clientX) / scale,
      }
    : {
        x: (event.clientX - bounds.left) / scale,
        y: (event.clientY - bounds.top) / scale,
      };
}
