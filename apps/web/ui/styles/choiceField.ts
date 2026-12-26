import type { CSSProperties } from "react";

type FieldStyle = Pick<
  CSSProperties,
  | "width"
  | "minWidth"
  | "minHeight"
  | "padding"
  | "border"
  | "borderRadius"
  | "backgroundColor"
  | "color"
  | "font"
  | "textAlign"
>;

// 仅允许调整字段外观和布局，图标及交互状态归 Choice 所有。
export function choiceField<const T extends FieldStyle>(
  style: T & Record<Exclude<keyof T, keyof FieldStyle>, never>,
  include?: "input",
) {
  const selector = include ? "input, [role=combobox]" : "[role=combobox]";
  return { [selector]: style };
}
