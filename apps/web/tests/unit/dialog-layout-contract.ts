import { dialogLayout } from "../../ui/styles/mixins";

// @ts-expect-error 弹窗必须声明空间不足时由哪一层滚动。
dialogLayout({ width: 560, height: "content" });
// @ts-expect-error 指定目标高度后不能再声明独立的高度上限。
dialogLayout({ width: 560, height: 408, maxHeight: 320, scroll: "body" });
