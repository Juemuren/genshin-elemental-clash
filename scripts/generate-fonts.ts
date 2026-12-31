import assert from "node:assert/strict";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { create } from "fontkit";
import subsetFont from "subset-font";
import { createServer } from "vite";
import type { collectText } from "./font-text.ts";

const fonts = "assets/fonts";
const source = readFileSync(join(fonts, "NotoSansSC-Variable.woff2"));
function parse(bytes: Buffer) {
  const face = create(bytes);
  assert("characterSet" in face);
  return face;
}
const original = parse(source);
const available = new Set(original.characterSet);
function ranges(points: number[]) {
  const result = [];
  for (let i = 0; i < points.length; i++) {
    const first = points[i];
    assert(first !== undefined);
    let last = first;
    while (points[i + 1] === last + 1) {
      last++;
      i++;
    }
    result.push(
      "U+" +
        first.toString(16) +
        (first === last ? "" : `-${last.toString(16)}`),
    );
  }
  return result.join(",").toUpperCase();
}
async function subset(name: string, points: number[]) {
  const options = {
    targetFormat: "woff2" as const,
    // 默认保留所有排版特性会将大量替代字形带入菜单分片。
    keepFeatures: [
      "liga",
      "kern",
      "ccmp",
      "vert",
      "vrt2",
      "halt",
      "palt",
      "vhal",
      "vpal",
      "locl",
      "mark",
      "mkmk",
      "calt",
      "clig",
      "rlig",
    ],
  };
  const bytes = await subsetFont(
    source,
    String.fromCodePoint(...points),
    options,
  );
  const face = parse(bytes);
  assert.deepEqual(new Set(face.characterSet), new Set(points));
  assert.deepEqual(face.variationAxes.wght, original.variationAxes.wght);
  console.log(name, points.length, "个码点", bytes.length, "字节");
  return bytes;
}
async function loadText() {
  const server = await createServer({
    configFile: false,
    optimizeDeps: { noDiscovery: true },
    appType: "custom",
    server: { middlewareMode: true, hmr: false, watch: null },
  });
  try {
    const module = await server.ssrLoadModule("/scripts/font-text.ts");
    const collect: typeof collectText = module.collectText;
    return collect();
  } finally {
    await server.close();
  }
}
async function generate() {
  const old = new Map<number, string>();
  for (const name of ["Menu", "Game"]) {
    const path = join(fonts, `NotoSansSC-${name}.woff2`);
    if (existsSync(path))
      for (const point of parse(readFileSync(path)).characterSet)
        old.set(point, name);
  }
  const { sources, menuChars } = await loadText();
  const missing = [];
  for (const [char, path] of sources) {
    const point = char.codePointAt(0);
    if (point !== undefined && !available.has(point))
      missing.push(`${JSON.stringify(char)} ${path}`);
  }
  assert(!missing.length, `源字体缺字：\n${missing.join("\n")}`);
  const menu: number[] = [],
    game: number[] = [],
    remaining: number[] = [];
  for (const point of [...available].sort((a, b) => a - b)) {
    const char = String.fromCodePoint(point);
    let group = "remaining";
    if (point < 128 || menuChars.has(char)) {
      menu.push(point);
      group = "Menu";
    } else if (sources.has(char)) {
      game.push(point);
      group = "Game";
    } else remaining.push(point);
    const before = old.get(point) ?? "remaining";
    if (old.size && before !== group)
      console.log(char, before, "→", group, sources.get(char) ?? "已移除");
  }
  const menuFont = await subset("Menu", menu);
  const gameFont = await subset("Game", game);
  const mapping = JSON.stringify(
    { menu: ranges(menu), game: ranges(game), remaining: ranges(remaining) },
    null,
    2,
  );
  writeFileSync(join(fonts, "NotoSansSC-Menu.woff2"), menuFont);
  writeFileSync(join(fonts, "NotoSansSC-Game.woff2"), gameFont);
  writeFileSync(join(fonts, "ranges.json"), `${mapping}\n`);
}
await generate();
