export function byName<T extends { 名称: string }>(templates: readonly T[]) {
  const result = Object.fromEntries(
    templates.map((template) => [template.名称, template]),
  );
  if (Object.keys(result).length !== templates.length)
    throw new Error("模板名称重复");
  return result as Record<T["名称"], T>;
}
