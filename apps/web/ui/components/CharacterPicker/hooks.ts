import { type RefObject, useLayoutEffect, useState } from "react";
import { panelContracts } from "../../styles/contracts";

/** 按面板自身获得的宽度在并排布局与分页布局之间切换。 */
export function usePaginatedLayout(container: RefObject<HTMLElement | null>) {
  const [paginated, setPaginated] = useState(false);
  useLayoutEffect(() => {
    const node = container.current;
    if (!node) return;
    const update = (width: number) => {
      setPaginated(width < panelContracts.picker.minWidth);
    };
    update(node.getBoundingClientRect().width);
    const observer = new ResizeObserver((entries) => {
      const entry = entries[0];
      if (entry) update(entry.contentRect.width);
    });
    observer.observe(node);
    return () => observer.disconnect();
  }, [container]);
  return paginated;
}
