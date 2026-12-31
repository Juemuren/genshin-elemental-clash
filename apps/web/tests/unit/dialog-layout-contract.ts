import type { ComponentProps } from "react";
import { dialogLayout } from "../../src/shared/styles/mixins";
import type { Panel } from "../../src/shared/ui/Panel";

// @ts-expect-error 弹窗必须声明空间不足时由哪一层滚动。
dialogLayout({ width: 560, height: "content" });
// @ts-expect-error 指定目标高度后不能再声明独立的高度上限。
dialogLayout({ width: 560, height: 408, maxHeight: 320, scroll: "body" });

type PanelProps = ComponentProps<typeof Panel>;
declare const props: PanelProps;
// @ts-expect-error 面板只接受预定义的密度。
props.density = "tight";
// @ts-expect-error 不允许通过内联样式覆盖面板留白。
props.style = { padding: 0 };
