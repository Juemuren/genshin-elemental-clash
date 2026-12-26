// 首帧与后续布局变化必须使用同一坐标系。观察器只负责通知，不提供另一套尺寸。
export function observeLayout(
  update: () => void,
  ...nodes: [Element, ...Element[]]
) {
  update();
  const observer = new ResizeObserver(() => update());
  for (const node of nodes) observer.observe(node);
  return () => observer.disconnect();
}
