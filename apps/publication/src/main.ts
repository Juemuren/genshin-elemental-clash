import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import { templateFiles } from "@gec/data/registry";
import { measure } from "./card/layout";
import { artwork } from "./content/artwork";
import { characters, effectText, hands } from "./content/catalog";
import { archive, rulesWithImages } from "./content/documents";
import { backs, deck, examples } from "./deck";
import { archiveBook, rulesBook } from "./print/book";
import { preview } from "./print/preview";
import { render } from "./print/render";
import { printDeck } from "./print/sheets";

function read(file: string) {
  return readFileSync(file, "utf8").replaceAll("\r\n", "\n");
}
function write(file: string, text: string) {
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, text);
}
// Vite 的 glob 在类型层只暴露字符串键，生成仅含类型引用的索引。
function registry() {
  const paths = Object.keys(templateFiles).sort();
  const union = (name: string, folder: string) =>
    `export type ${name} =\n${paths
      .filter((p) => p.includes(`/${folder}/`))
      .map((p) => `  | typeof import("${p.slice(0, -3)}").default`)
      .join("\n")};\n`;
  return `// pnpm generate:docs\n${union("Cards", "cards")}${union("Characters", "characters")}`;
}
export async function generate(mode: string, local: boolean) {
  if (mode === "preview") {
    const dir = local ? "artifacts/preview-local" : "artifacts/preview";
    mkdirSync(dir, { recursive: true });
    return preview(dir, local ? artwork : undefined);
  }
  const files = examples();
  const source = "docs/user/rules.md";
  const rules = rulesWithImages(readFileSync(source, "utf8"), files);
  const archives = archive(readFileSync("docs/user/archives.md", "utf8"));
  const docs = new Map([
    ["packages/data/src/registry.generated.d.ts", registry()],
    [source, rules],
    ["docs/user/archives.md", archives],
  ]);
  for (const [name, { svg }] of files)
    docs.set(`assets/cards/examples/${name}.svg`, svg);
  if (!local && ["all", "cards", "docs", "check"].includes(mode)) {
    for (const [file, text] of docs) {
      if (mode === "check") {
        if (!existsSync(file) || read(file) !== text.replaceAll("\r\n", "\n"))
          throw new Error(`请重新生成 ${file}`);
      } else write(file, text);
    }
  }
  if (mode === "check" || mode === "docs") return;
  const dir = local ? "artifacts/print-local" : "artifacts/print";
  const all = mode === "all" || mode === "pdf";
  if (all || mode === "rules") {
    await render(rulesBook(rules, files), `${dir}/原神杀-游戏规则.pdf`);
    if (!all) return;
  }
  const advance = await measure(
    [...characters, ...hands].flatMap((e) => e.effects.map(effectText)),
  );
  const cards = deck(advance, local ? artwork : undefined);
  if (all || mode === "archives") {
    await render(archiveBook(archives, cards), `${dir}/原神杀-游戏图鉴.pdf`);
    if (!all) return;
  }
  for (const c of cards) write(`${dir}/cards/${c.path}.svg`, c.svg);
  for (const [kind, svg] of Object.entries(backs))
    write(`${dir}/cards/牌背/${kind === "手牌" ? "手" : kind}牌.svg`, svg);
  for (const [name, { svg, template }] of files)
    if (template) write(`${dir}/cards/${name}.svg`, svg);
  write(
    `${dir}/manifest.json`,
    JSON.stringify(
      cards.map(({ kind, path, copies }) => ({ kind, path, copies })),
      null,
      2,
    ),
  );
  if (mode !== "cards") await printDeck(cards, `${dir}/原神杀-实体卡套装.pdf`);
}
