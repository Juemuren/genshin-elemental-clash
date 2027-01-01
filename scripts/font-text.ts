import { globSync, readFileSync } from "node:fs";

const menuFile = "apps/web/src/locales/zh-CN/menu.json";
const symbolsFile = "apps/web/src/shared/symbols.json";
const books = ["docs/user/rules.md", "docs/user/archives.md"];

export function fontInputs() {
  return [
    menuFile,
    symbolsFile,
    ...globSync([
      "apps/web/src/locales/zh-CN/*.json",
      "apps/web/src/game/messages/locales/zh-CN/*.json",
    ])
      .map((path) => path.replaceAll("\\", "/"))
      .filter((path) => path !== menuFile)
      .sort(),
    ...books,
  ];
}

export async function collectText(files: string[]) {
  const { readBook } = await import("@gec/markdown");
  const sources = new Map<string, string>();
  const menuChars = new Set<string>();
  function add(text: string, path: string, menu = false) {
    for (const char of text) {
      if (/[\r\n\t]/u.test(char)) continue;
      if (menu) menuChars.add(char);
      if (!sources.has(char)) sources.set(char, path);
    }
  }
  function translations(value: unknown, path: string, menu: boolean) {
    if (typeof value === "string")
      add(
        value.replaceAll(/\{\{[^}]+\}\}|<\/?[\w-]+\s*\/?>/gu, ""),
        path,
        menu,
      );
    else if (value && typeof value === "object")
      for (const [key, item] of Object.entries(value))
        translations(item, `${path}.${key}`, menu);
  }
  for (const file of files) {
    const source = readFileSync(file, "utf8");
    if (file.endsWith(".json")) {
      translations(JSON.parse(source), file, file === menuFile);
      continue;
    }
    const book = readBook(source, file, { hideComments: true });
    add(book.title, file);
    for (const token of book.tokens) {
      const path = `${file} 正文第 ${(token.map?.[0] ?? 0) + 1} 行`;
      if (token.type === "fence" || token.type === "code_block")
        add(token.content, path);
      for (const child of token.children ?? [])
        if (child.type === "text" || child.type === "code_inline")
          add(child.content, path);
    }
  }
  return { sources, menuChars };
}
