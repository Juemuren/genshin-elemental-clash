import type { CSSProperties } from "react";
import type { ExactObject } from "../exactProps";

type Length = `${number}px` | `${number}rem`;

type FieldStyle = Pick<
  CSSProperties,
  | "width"
  | "minWidth"
  | "minHeight"
  | "border"
  | "borderRadius"
  | "backgroundColor"
  | "color"
> & {
  font?: "inherit";
  padding?: number | Length | `${Length} ${Length}`;
};

// 仅允许调整字段外观和布局，图标及交互状态归 Choice 所有。
export function choiceField<const T extends FieldStyle>(
  style: ExactObject<FieldStyle, T>,
  include?: "input",
) {
  const selector = include ? "input, [role=combobox]" : "[role=combobox]";
  return { [selector]: style };
}
