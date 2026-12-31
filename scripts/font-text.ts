import { modeTemplates } from "@gec/data/modes";
import { stories } from "@gec/data/stories";
import {
  cardTemplates,
  characterTemplates,
  skillTemplates,
} from "@gec/data/templates";
import { pointTemplates } from "@gec/data/templates/points";
import { reactionTemplates } from "@gec/data/templates/reactions";
import { statusTemplates } from "@gec/data/templates/statuses";
import { suitCodes } from "@gec/dsl/encoding";
import { books, interfaceText, suitAppearance } from "@gec/web/font-text";
import { fixed, messages } from "@gec/web/resources";
import MarkdownIt from "markdown-it";

export function collectText() {
  const sources = new Map<string, string>();
  function add(text: string, path: string) {
    for (const char of text)
      if (!/[\r\n\t]/u.test(char) && !sources.has(char))
        sources.set(char, path);
  }
  function translations(value: unknown, path: string) {
    if (typeof value === "string")
      add(value.replaceAll(/\{\{[^}]+\}\}|<\/?[\w-]+\s*\/?>/gu, ""), path);
    else if (value && typeof value === "object")
      for (const [key, item] of Object.entries(value))
        translations(item, `${path}.${key}`);
  }
  const { menu, ...other } = fixed;
  translations(menu, "web.fixed.menu");
  const menuChars = new Set(sources.keys());
  translations(other, "web.fixed");
  translations({ messages, interfaceText }, "web");
  for (const suit of Object.values(suitCodes))
    add(suitAppearance(suit).symbol, suit);
  for (const item of [
    ...cardTemplates.values(),
    ...skillTemplates.values(),
    ...characterTemplates.values(),
    ...modeTemplates.values(),
    ...stories,
    ...Object.values(pointTemplates),
    ...Object.values(reactionTemplates),
    ...Object.values(statusTemplates),
  ]) {
    add(item.名称, item.名称);
    if ("描述" in item && typeof item.描述 === "string")
      add(item.描述, `${item.名称}.描述`);
  }
  for (const card of cardTemplates.values()) {
    add(card.类型 + card.子类型, card.名称);
    if (!("费用" in card)) continue;
    for (const key of ["使用", "打出"] as const) {
      if (card[key]?.描述) add(card[key].描述, `${card.名称}.${key}`);
    }
  }
  for (const character of characterTemplates.values()) {
    add(character.势力 + character.子势力, character.名称);
  }
  const md = new MarkdownIt({ html: true });
  for (const [file, book] of Object.entries(books)) {
    add(book.title, file);
    for (const token of md.parse(book.body, {})) {
      const path = `${file}.md 正文第 ${(token.map?.[0] ?? 0) + 1} 行`;
      if (token.type === "fence" || token.type === "code_block")
        add(token.content, path);
      for (const child of token.children ?? [])
        if (child.type === "text" || child.type === "code_inline")
          add(child.content, path);
    }
  }
  return { sources, menuChars };
}
