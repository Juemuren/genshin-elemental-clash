import GithubSlugger from "github-slugger";
import MarkdownIt from "markdown-it";
import { version } from "../../../../package.json";
import type { Card, Example } from "../deck";
import coverTemplate from "./book-cover.html?raw";

function illustration(svg: string) {
  return `data:image/svg+xml;base64,${Buffer.from(svg).toString("base64")}`;
}

function book(
  title: string,
  source: string,
  pictures?: Map<string, string>,
  examples?: Map<string, string>,
) {
  const md = new MarkdownIt();
  md.renderer.rules.image = (tokens, i) => {
    const token = tokens[i];
    if (!token) throw new Error("缺少插图标记");
    const src = decodeURIComponent(String(token.attrGet("src") ?? ""));
    const svg = examples?.get(src);
    if (!svg) throw new Error(`规则缺少插图 ${src}`);
    return `<img alt="${md.utils.escapeHtml(token.content)}" src="${illustration(svg)}">`;
  };
  const slugger = new GithubSlugger();
  const toc: string[] = [];
  const start = source.search(/^# /m);
  if (start < 0) throw new Error(`${title}缺少一级标题`);
  const tokens = md.parse(
    source.slice(start).replace(/<!--[\s\S]*?-->/g, ""),
    {},
  );
  let entry = false;
  md.renderer.rules.heading_open = (tokens, i, options, _env, renderer) => {
    const heading = tokens[i];
    const name = tokens[i + 1]?.content;
    if (!heading || !name) throw new Error("缺少标题内容");
    const id = slugger.slug(name);
    heading.attrSet("id", id);
    if (heading.tag === "h1" || heading.tag === "h2")
      toc.push(
        `<a class="${heading.tag}" href="#${id}">${md.utils.escapeHtml(name)}<span class="page-number"></span></a>`,
      );
    let prefix = entry ? "</div></div>" : "";
    entry = !!pictures && heading.tag === "h4";
    if (entry) {
      const svg = pictures?.get(name);
      if (!svg) throw new Error(`图鉴缺少牌面 ${name}`);
      prefix += `<div class="entry"><img alt="${md.utils.escapeHtml(name)}" src="${illustration(svg)}"><div>`;
    }
    return prefix + renderer.renderToken(tokens, i, options);
  };
  const body = md.renderer.render(tokens, md.options, {});
  const cover = coverTemplate
    .replaceAll("{{title}}", title)
    .replaceAll("{{version}}", version)
    .replaceAll("{{toc}}", toc.join(""));
  return `<article>${cover}${body}${entry ? "</div></div>" : ""}</article>`;
}

export function archiveBook(source: string, cards: Card[]) {
  const pictures = new Map<string, string>();
  for (const card of cards) {
    if (card.kind !== "角色" && card.kind !== "手牌") continue;
    const { name } = card;
    if (!pictures.has(name)) pictures.set(name, card.svg);
  }
  return book("游戏图鉴", source, pictures);
}

export function rulesBook(source: string, files: Map<string, Example>) {
  // 独立印刷的规则保留图鉴条目名称，去掉指向 Markdown 文件的链接。
  const printable = source.replace(/\[([^\]]+)\]\(archives\.md#[^)]+\)/g, "$1");
  const images = new Map<string, string>();
  for (const [path, { svg }] of files)
    images.set(`../../../assets/cards/examples/${path}.svg`, svg);
  return book("游戏规则", printable, undefined, images);
}
