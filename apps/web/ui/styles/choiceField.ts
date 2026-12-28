import type { CSSProperties } from "react";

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

// keyof 联合只保留公共键，逐个分支取键才能拒绝仅在某个分支出现的额外属性。
type Keys<T> = T extends unknown ? keyof T : never;
export type ExactProps<Shape, Props> = Shape &
  Props &
  Record<Exclude<Keys<Props>, keyof Shape>, never>;

// 仅允许调整字段外观和布局，图标及交互状态归 Choice 所有。
export function choiceField<const T extends FieldStyle>(
  style: ExactProps<FieldStyle, T>,
  include?: "input",
) {
  const selector = include ? "input, [role=combobox]" : "[role=combobox]";
  return { [selector]: style };
}
