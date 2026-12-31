import { observeLayout } from "../../src/shared/layout/observeLayout";
import { choiceField } from "../../src/shared/styles/choiceField";
import { stageSize } from "../../src/shared/styles/mixins";

// @ts-expect-error 舞台尺寸必须区分基础值、布局上限和屏幕下限。
stageSize(36, 58, 28);
// @ts-expect-error 屏幕目标不能替代布局上限。
stageSize({ base: 36, screenMin: 28 });

const decorated = { minWidth: 112, backgroundImage: "url(arrow.svg)" };
// @ts-expect-error 即使样式来自变量，页面也不能给下拉框叠加图标。
choiceField(decorated);
// @ts-expect-error 下拉框不接受伪元素。
choiceField({ minWidth: 112, "&::after": { content: "▼" } });
// @ts-expect-error 文字和箭头由组件统一对齐。
choiceField({ textAlign: "left" });
declare const resize: ResizeObserverCallback;
// @ts-expect-error 初始测量和后续测量共用无参回调。
observeLayout(resize, document.body);

declare const conditional:
  | { width: number }
  | { width: number; position: "absolute" };
// @ts-expect-error 部分分支包含未开放的定位参数。
choiceField(conditional);
// @ts-expect-error 不允许用不对称内边距移动内容。
choiceField({ padding: "0 2px 0 50px" });
