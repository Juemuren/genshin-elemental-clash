import { type ComponentProps, lazy, type ReactNode } from "react";
import type { ExactProps } from "../../../shared/exactProps";

const Dialog = lazy(() => import("./index"));

// lazy 提取的是普通参数类型，需在调用处重新推导展开对象中的额外键。
export const ReferenceDialog: <P>(
  props: ExactProps<ComponentProps<typeof Dialog>, P>,
) => ReactNode = Dialog;
