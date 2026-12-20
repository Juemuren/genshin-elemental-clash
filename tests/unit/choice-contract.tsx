import { Choice } from "../../apps/web/ui/components/Choice";

const options = [
  ["latest", "新"],
  ["oldest", "旧"],
] as const;
const props = { label: "排序", options, onChange: (_value: string) => {} };

// @ts-expect-error 当前值不能扩宽选项的取值范围。
<Choice {...props} value="unknown" />;
// @ts-expect-error 回调必须接受所有可选值。
<Choice {...props} value="latest" onChange={(_value: "latest") => {}} />;
