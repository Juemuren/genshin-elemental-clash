import assert from "node:assert/strict";
import {
  copyFileSync,
  existsSync,
  mkdtempDisposableSync,
  readFileSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { create } from "fontkit";
import subsetFont from "subset-font";
import { createServer } from "vite";
import { menuText } from "./font-menu.ts";
import type { collectText } from "./font-text.ts";

const fonts = "assets/fonts";
const files = ["NotoSansSC-Menu.woff2", "NotoSansSC-Game.woff2", "ranges.json"];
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
async function subset(dir: string, name: string, points: number[]) {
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
  writeFileSync(join(dir, `NotoSansSC-${name}.woff2`), bytes);
  console.log(name, points.length, "个码点", bytes.length, "字节");
}
async function bodyText() {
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
async function generate(dir: string) {
  const old = new Map<number, string>();
  if (files.every((file) => existsSync(join(fonts, file)))) {
    for (const file of files) copyFileSync(join(fonts, file), join(dir, file));
    for (const name of ["Menu", "Game"]) {
      for (const point of parse(
        readFileSync(join(dir, `NotoSansSC-${name}.woff2`)),
      ).characterSet)
        old.set(point, name);
    }
  } else {
    for (const name of ["Menu", "Game"])
      writeFileSync(join(dir, `NotoSansSC-${name}.woff2`), source);
    writeFileSync(
      join(dir, "ranges.json"),
      JSON.stringify({ menu: "U+0-10FFFF", game: "U+0", remaining: "U+0" }),
    );
  }
  const sources = await bodyText();
  const visible = await menuText(dir, false);
  for (const [char, label] of visible) sources.set(char, label);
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
    if (point < 128 || visible.has(char)) {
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
  await subset(dir, "Menu", menu);
  await subset(dir, "Game", game);
  writeFileSync(
    join(dir, "ranges.json"),
    `${JSON.stringify(
      { menu: ranges(menu), game: ranges(game), remaining: ranges(remaining) },
      null,
      2,
    )}\n`,
  );
  const verified = await menuText(dir, true);
  assert.deepEqual(new Set(verified.keys()), new Set(visible.keys()));
  for (const file of files) copyFileSync(join(dir, file), join(fonts, file));
}
using directory = mkdtempDisposableSync(join(tmpdir(), "web-fonts-"));
await generate(directory.path);
