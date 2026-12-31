import type { TFunction } from "i18next";
import type common from "../ui/locales/zh-CN.json";
export interface UiResources {
  common: typeof common;
}
type Paths<T> = {
  [K in keyof T & string]: T[K] extends string ? K : `${K}.${Paths<T[K]>}`;
}[keyof T & string];
export type UiKey = Paths<UiResources>;
export type InterpolationValues = Record<string, string | number>;
export const copy = (
  t: TFunction,
  key: UiKey,
  values: InterpolationValues = {},
) => t(`ui.${key}`, values);
