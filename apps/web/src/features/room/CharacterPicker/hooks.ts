import { type RefObject, useLayoutEffect, useState } from "react";
import { observeLayout } from "../../../shared/layout/observeLayout";
import { panelContracts } from "../../../shared/styles/contracts";

/** 按面板自身获得的宽度在并排布局与分页布局之间切换。 */
export function usePaginatedLayout(container: RefObject<HTMLElement | null>) {
  const [paginated, setPaginated] = useState(false);
  useLayoutEffect(() => {
    const node = container.current;
    if (!node) return;
    return observeLayout(() => {
      setPaginated(node.clientWidth < panelContracts.picker.minWidth);
    }, node);
  }, [container]);
  return paginated;
}
