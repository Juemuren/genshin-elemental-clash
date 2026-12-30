import { HelpTip } from "../../src/ui/components/HelpTip";

const tip = { label: "帮助", text: "说明" };
<HelpTip {...tip} id="hint" />;
// @ts-expect-error 组件自行处理点击与关闭。
<HelpTip {...tip} onClick={() => {}} />;
const positioned = { ...tip, style: { left: 12 } };
// @ts-expect-error 展开变量也不能接管浮层定位。
<HelpTip {...positioned} />;
declare const variant: typeof tip | (typeof tip & { className: string });
// @ts-expect-error 联合分支不能注入外部样式。
<HelpTip {...variant} />;
