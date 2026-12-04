import type * as z from "zod";

export function contentName(path: string) {
  return path.slice(path.lastIndexOf("/") + 1, path.lastIndexOf("."));
}

export function loadContent<T extends { id: string; order?: number }>(
  files: Record<string, unknown>,
  schema: z.ZodType<T>,
) {
  const entries = Object.entries(files).map(([path, value]) => {
    const parsed = schema.safeParse(value);
    if (!parsed.success) throw new Error(`${path}: ${parsed.error.message}`);
    return { ...parsed.data, name: contentName(path) };
  });
  const ids = new Set<string>();
  for (const { id } of entries) {
    if (ids.has(id)) throw new Error(`重复的内容 ID：${id}`);
    ids.add(id);
  }
  return entries.sort(
    (left, right) =>
      (left.order ?? Number.MAX_SAFE_INTEGER) -
      (right.order ?? Number.MAX_SAFE_INTEGER),
  );
}
