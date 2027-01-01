import GithubSlugger from "github-slugger";
import MarkdownIt from "markdown-it";
import { isNode, parseDocument } from "yaml";
import { z } from "zod";

import { regions, replaceRegions } from "./regions.ts";

const metadata = z.object({ title: z.string().trim().min(1) });

function header(source: string, file: string) {
  const opening = /^\uFEFF?---[ \t]*\r?\n/.exec(source);
  if (!opening) throw new Error(`${file}:1 缺少 front matter`);
  const content = source.slice(opening[0].length);
  const end = /^---[ \t]*\r?$(?:\n)?/m.exec(content);
  if (!end) throw new Error(`${file}:1 front matter 未闭合`);
  const yaml = content.slice(0, end.index);
  const doc = parseDocument(yaml);
  const error = doc.errors[0];
  if (error)
    throw new Error(
      `${file}:${(error.linePos?.[0]?.line ?? 1) + 1} ${error.message}`,
    );
  const result = metadata.safeParse(doc.toJS());
  if (!result.success) {
    const value = doc.get("title", true);
    const offset = isNode(value) ? (value.range?.[0] ?? 0) : 0;
    throw new Error(
      `${file}:${yaml.slice(0, offset).split("\n").length + 1} title 应为非空字符串`,
    );
  }
  const start = end.index + end[0].length;
  return {
    title: result.data.title,
    body: content.slice(start),
    offset: content.slice(0, start).split("\n").length,
  };
}

export function updateBook(
  source: string,
  file: string,
  values: ReadonlyMap<string, string>,
) {
  const { body, offset } = header(source, file);
  return (
    source.slice(0, source.length - body.length) +
    replaceRegions(body, file, values, offset)
  );
}

export function readBook(
  source: string,
  file: string,
  { hideComments = false } = {},
) {
  const { title, body, offset } = header(source, file);
  const { lines, hidden } = regions(body, file, offset, hideComments);
  const numbers: number[] = [];
  const clean = lines
    .filter((_, i) => {
      if (hidden.has(i)) return false;
      numbers.push(i + offset + 1);
      return true;
    })
    .join("");
  const parsed = indexMarkdown(clean, true);
  for (const section of parsed.sections)
    section.line = numbers[section.line - 1] ?? section.line;
  if (!parsed.sections.length) throw new Error(`${file} 缺少一级标题`);
  return { ...parsed, title };
}

export interface Section {
  title: string;
  level: number;
  anchor: string;
  line: number;
  tokenIndex: number;
  start: number;
  bodyStart: number;
  directEnd: number;
  end: number;
  parent?: Section;
}

export function original(
  source: string,
  section: Section,
  { heading = true, children = true } = {},
) {
  return source.slice(
    heading ? section.start : section.bodyStart,
    children ? section.end : section.directEnd,
  );
}

export function parseMarkdown(source: string) {
  return indexMarkdown(source, false);
}

function indexMarkdown(source: string, book: boolean) {
  const markdown = new MarkdownIt({ html: false });
  const tokens = markdown.parse(source, {});
  const lines = [
    0,
    ...Array.from(source.matchAll(/\r\n?|\n/g), (m) => m.index + m[0].length),
  ];
  const slugger = new GithubSlugger();
  const sections: Section[] = [];
  const stack: Section[] = [];
  const anchors = new Map<string, Section>();
  let first = 0;
  for (const [i, token] of tokens.entries()) {
    if (token.type !== "heading_open" || !token.map || token.level !== 0)
      continue;
    const level = Number(token.tag.slice(1));
    if (book && !sections.length) {
      if (level !== 1) continue;
      first = i;
    }
    const title = tokens[i + 1]?.content ?? "";
    const anchor = slugger.slug(title);
    const [from, to] = token.map;
    const start = lines[from] ?? source.length;
    const previous = sections.at(-1);
    if (previous) previous.directEnd = start;
    while ((stack.at(-1)?.level ?? 0) >= level) {
      const closed = stack.pop();
      if (closed) closed.end = start;
    }
    const section = {
      title,
      anchor,
      tokenIndex: i - first,
      level,
      line: from + 1,
      start,
      bodyStart: lines[to] ?? source.length,
      directEnd: source.length,
      end: source.length,
      parent: stack.at(-1),
    };
    sections.push(section);
    stack.push(section);
    anchors.set(anchor, section);
    token.attrSet("id", anchor);
  }
  const start = sections[0]?.start ?? source.length;
  return {
    source,
    sections,
    anchors,
    markdown,
    tokens: tokens.slice(first),
    contentTokens(section: Section, children = true) {
      const end = children ? section.end : section.directEnd;
      const next = sections.find((s) => s.start === end);
      // 每个标题由打开、行内内容、关闭三个令牌组成。
      return tokens.slice(
        first + section.tokenIndex + 3,
        next ? first + next.tokenIndex : tokens.length,
      );
    },
    toc: source.slice(0, start),
    body: source.slice(start),
  };
}

export function reference(href: string | number | null) {
  if (typeof href !== "string") return;
  const match = /^(?:(?:\.\/)?(archives\.md))?#(.+)$/.exec(href);
  if (!match?.[2]) return;
  try {
    return { file: match[1] ?? "", anchor: decodeURIComponent(match[2]) };
  } catch {
    return;
  }
}
