// 同一个对象的点击、查看和放下可能有不同语义。注册组件当前渲染的操作，避免在路由层解析牌号或重建草稿。
type Actions = {
  details: () => void;
  close: () => void;
  accept?: () => void;
};
export const itemActions = new WeakMap<HTMLElement, Actions>();

export function registerItem(node: HTMLElement | null, actions: Actions) {
  if (!node) return;
  itemActions.set(node, actions);
  return () => {
    itemActions.delete(node);
  };
}
