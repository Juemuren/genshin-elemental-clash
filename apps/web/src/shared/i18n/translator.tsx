import type { TFunction } from "i18next";
import type { ReactElement } from "react";
import { Trans } from "react-i18next";
import type { Templates } from "./templates.generated";

export type InterpolationValues = Record<string, string | number>;
type Key = keyof Templates;
type Values<K extends Key> = Templates[K]["values"];
export type TextKey = {
  [K in Key]: Templates[K]["slots"] extends never ? K : never;
}[Key];
type RichKey = Exclude<Key, TextKey>;
type Args<K extends TextKey> =
  Values<K> extends never ? [] : [values: Values<K>];

export function message<K extends TextKey>(key: K, values: Values<NoInfer<K>>) {
  return { key, values };
}

export function text<K extends TextKey>(
  t: TFunction,
  key: K,
  ...args: Args<NoInfer<K>>
): string;
export function text(
  t: TFunction,
  key: TextKey,
  values: Record<string, string | number> = {},
) {
  return t(key, values);
}

export function rich<K extends RichKey>(
  t: TFunction,
  key: K,
  values: Values<NoInfer<K>> extends never
    ? Record<string, never>
    : Values<NoInfer<K>>,
  components: Record<Templates[NoInfer<K>]["slots"], ReactElement>,
) {
  return <Trans t={t} i18nKey={key} values={values} components={components} />;
}
