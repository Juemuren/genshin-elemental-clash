import MarkdownIt from "markdown-it";

// 只用块级解析识别独立注释，绝不渲染此解析器的输出。
const blocks = new MarkdownIt({ html: true }).disable("inline");
const marker = /^<!-- (\/?)generate:([^<>\r\n]+?) -->[ \t]*$/;

export function regions(
  source: string,
  file: string,
  offset: number,
  hideComments = false,
) {
  const lines = source.split(/(?<=\n)/);
  const ranges = new Map<string, { start: number; end: number }>();
  const hidden = new Set<number>();
  let open: { name: string; line: number } | undefined;
  function fail(line: number, message: string): never {
    throw new Error(`${file}:${line + offset + 1} ${message}`);
  }
  for (const token of blocks.parse(source, {})) {
    if (token.type !== "html_block" || !token.map) continue;
    const line = token.map[0];
    const raw = lines[line]?.replace(/\r?\n$/, "") ?? "";
    if (!/^\s*<!--\s*\/?generate:/.test(raw)) {
      if (hideComments && /^\s*<!--/.test(raw)) {
        for (let i = line; i < token.map[1]; i++) hidden.add(i);
      }
      continue;
    }
    const match = marker.exec(raw);
    const name = match?.[2];
    if (!name || name !== name.trim()) return fail(line, "生成标记格式错误");
    if (match?.[1]) {
      if (!open || open.name !== name)
        return fail(line, `结束标记不匹配 ${name}`);
      ranges.set(name, { start: open.line + 1, end: line });
      open = undefined;
    } else {
      if (open) return fail(line, `生成区域不能嵌套 ${name}`);
      if (ranges.has(name)) return fail(line, `生成区域重复 ${name}`);
      open = { name, line };
    }
    hidden.add(line);
    if (/^\r?\n$/.test(lines[line + 1] ?? "")) hidden.add(line + 1);
  }
  if (open) return fail(open.line, `生成区域未闭合 ${open.name}`);
  return { lines, ranges, hidden };
}

export function replaceRegions(
  source: string,
  file: string,
  values: ReadonlyMap<string, string>,
  offset: number,
) {
  const { lines, ranges } = regions(source, file, offset);
  for (const name of values.keys()) {
    if (!ranges.has(name)) throw new Error(`${file} 缺少生成区域 ${name}`);
  }
  let cursor = 0;
  let output = "";
  for (const [name, { start, end }] of ranges) {
    const value = values.get(name);
    if (value === undefined)
      throw new Error(`${file}:${start + offset} 未知生成区域 ${name}`);
    const newline = lines[start - 1]?.endsWith("\r\n") ? "\r\n" : "\n";
    output +=
      lines.slice(cursor, start).join("") +
      newline +
      value.replace(/\r?\n/g, newline) +
      newline +
      newline;
    cursor = end;
  }
  return output + lines.slice(cursor).join("");
}
