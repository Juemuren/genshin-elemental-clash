import {
  type LogicalAxis,
  logicalLength,
  type ScreenBox,
} from "../e2e/geometry";

declare const rawBox: { x: number; y: number; width: number; height: number };
declare const screenBox: ScreenBox;
const axis: LogicalAxis = "height";
logicalLength(screenBox, true, axis);
// @ts-expect-error 原始 Playwright 边界框必须经 screenBox 转换后才能参与逻辑尺寸比较。
logicalLength(rawBox, true, "height");
// @ts-expect-error 只能比较逻辑宽高轴，屏幕轴由 rotated 参数自动换算。
logicalLength(screenBox, true, "screenWidth");
