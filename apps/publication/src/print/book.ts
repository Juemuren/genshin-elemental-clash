import { readBook, reference } from "@gec/markdown";
import { version } from "../../../../package.json";
import { type Card, type Example, exampleLink } from "../deck";
import coverTemplate from "./book-cover.html?raw";

function illustration(svg: string) {
  return `data:image/svg+xml;base64,${Buffer.from(svg).toString("base64")}`;
}

function book(
  file: string,
  source: string,
  pictures?: Map<string, string>,
  examples?: Map<string, string>,
) {
  const {
    markdown: md,
    tokens,
    title,
  } = readBook(
    source.replace(/<!--[\s\S]*?-->/g, (comment) =>
      comment.replace(/[^\r\n]/g, ""),
    ),
    file,
  );
  md.renderer.rules.image = (tokens, i) => {
    const token = tokens[i];
    if (!token) throw new Error("缺少插图标记");
    const src = decodeURIComponent(String(token.attrGet("src") ?? ""));
    const svg = examples?.get(src);
    if (!svg) throw new Error(`规则缺少插图 ${src}`);
    return `<img alt="${md.utils.escapeHtml(token.content)}" src="${illustration(svg)}">`;
  };
  const toc: string[] = [];
  for (const token of tokens) {
    if (!token.children) continue;
    let omit = false;
    token.children = token.children.filter((child) => {
      if (child.type === "link_open")
        omit = !!reference(child.attrGet("href"))?.file;
      if (child.type === "link_close" && omit) {
        omit = false;
        return false;
      }
      return !(child.type === "link_open" && omit);
    });
  }
  let entry = false;
  md.renderer.rules.heading_open = (tokens, i, options, _env, renderer) => {
    const heading = tokens[i];
    const name = tokens[i + 1]?.content;
    if (!heading || !name) throw new Error("缺少标题内容");
    const id = heading.attrGet("id");
    if (!id) return renderer.renderToken(tokens, i, options);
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
  const escaped = md.utils.escapeHtml(title);
  const cover = coverTemplate
    .replaceAll("{{version}}", version)
    .replaceAll("{{toc}}", () => toc.join(""))
    .replaceAll("{{title}}", () => escaped);
  return `<title>${escaped}</title><article>${cover}${body}${entry ? "</div></div>" : ""}</article>`;
}

export function archiveBook(source: string, cards: Card[]) {
  const pictures = new Map<string, string>();
  for (const card of cards) {
    if (card.kind !== "角色" && card.kind !== "手牌") continue;
    const { name } = card;
    if (!pictures.has(name)) pictures.set(name, card.svg);
  }
  return book("archives.md", source, pictures);
}

export function rulesBook(source: string, files: Map<string, Example>) {
  const images = new Map<string, string>();
  for (const [path, { svg }] of files) images.set(exampleLink(path), svg);
  return book("rules.md", source, undefined, images);
}
