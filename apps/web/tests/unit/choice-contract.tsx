import { Choice } from "../../src/ui/components/Choice";
import { SettingChoice } from "../../src/ui/components/Settings/SettingChoice";

const options = [
  ["latest", "新"],
  ["oldest", "旧"],
] as const;
const props = { label: "排序", options, onChange: (_value: string) => {} };
<Choice {...props} value="latest" placement="anchor" />;
const orphan = [["child", "子项", "missing"]] as const;
// @ts-expect-error 父项引用不能扩宽选项的键集。
<Choice {...props} options={orphan} value="child" />;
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

declare const variant: typeof props | typeof offset;
// @ts-expect-error 联合的单个分支也不能夹带偏移。
<Choice {...variant} value="latest" />;
const setting = {
  name: "ratio",
  value: "auto",
  label: "比例",
  format: String,
  onChange: () => {},
} as const;
<SettingChoice {...setting} placement="center" />;
const custom = { ...setting, className: "override" };
// @ts-expect-error 设置包装器也拒绝展开变量中的外部样式。
<SettingChoice {...custom} />;
// @ts-expect-error 允许的选项只能来自当前设置。
<SettingChoice {...setting} allowed={["none"]} />;
