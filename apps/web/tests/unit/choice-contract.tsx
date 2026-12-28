import { Choice } from "../../ui/components/Choice";

const options = [
  ["latest", "新"],
  ["oldest", "旧"],
] as const;
const props = { label: "排序", options, onChange: (_value: string) => {} };
<Choice {...props} value="latest" placement="anchor" />;
const offset = { ...props, offset: 12 };
// @ts-expect-error 展开变量也不能自定义浮层偏移。
<Choice {...offset} value="latest" />;
// @ts-expect-error 不支持任意弹出方向。
<Choice {...props} value="latest" placement="left" />;
// @ts-expect-error 内部样式不开放。
<Choice {...props} value="latest" style={{ textAlign: "left" }} />;

// @ts-expect-error 当前值不能扩宽选项的取值范围。
<Choice {...props} value="unknown" />;
// @ts-expect-error 回调必须接受所有可选值。
<Choice {...props} value="latest" onChange={(_value: "latest") => {}} />;
