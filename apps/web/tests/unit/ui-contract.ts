import { observeLayout } from "../../ui/hooks/observeLayout";
import { choiceField } from "../../ui/styles/choiceField";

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
