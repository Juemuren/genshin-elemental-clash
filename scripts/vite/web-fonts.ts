import assert from "node:assert/strict";
import { hash } from "node:crypto";
import { existsSync, globSync, readFileSync, writeFileSync } from "node:fs";
import { relative, resolve } from "node:path";
import { normalizePath, type Plugin, runnerImport } from "vite";
import type * as FontText from "../font-text.ts";

const sourcePath = "assets/fonts/NotoSansSC-Variable.woff2";
const manifest = "assets/fonts/inputs.cache";
const mappingFile = "assets/fonts/ranges.json";
const menuFile = "assets/fonts/NotoSansSC-Menu.woff2";
const gameFile = "assets/fonts/NotoSansSC-Game.woff2";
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

function cached(path: string) {
  return existsSync(path) ? readFileSync(path) : undefined;
}

// 上次的依赖列表看不到 import.meta.glob 新匹配的模板，另计入当前文件名。
function fingerprint(files: string[]) {
  const paths = globSync("packages/data/src/**/*.ts").sort();
  const parts = [...files, menuFile, gameFile, mappingFile].map((file) => {
    const bytes = cached(file);
    return [file, bytes && hash("sha256", bytes)];
  });
  return hash("sha256", JSON.stringify([paths, parts]));
}

async function generate() {
  const [digest, ...files] = cached(manifest)?.toString().split("\n") ?? [];
  if (digest && digest === fingerprint(files)) return files;

  const { create } = await import("fontkit");
  function parse(bytes: Buffer) {
    const face = create(bytes);
    assert("characterSet" in face);
    return face;
  }
  const { module, dependencies } = await runnerImport<typeof FontText>(
    "./scripts/font-text.ts",
    { resolve: { noExternal: [/^@gec\//] } },
  );
  const { sources, menuChars } = module.collectText();
  const source = readFileSync(sourcePath);
  const original = parse(source);
  const available = new Set(original.characterSet);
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
    if (point < 128 || menuChars.has(char)) menu.push(point);
    else if (sources.has(char)) game.push(point);
    else remaining.push(point);
  }

  const inputs = [
    hash("sha256", source),
    hash("sha256", readFileSync("pnpm-lock.yaml")),
    options,
  ];
  async function subset(path: string, points: number[]) {
    const keyPath = `${path}.cache`;
    const key = (bytes: Buffer) =>
      hash(
        "sha256",
        JSON.stringify([...inputs, points, hash("sha256", bytes)]),
      );
    const previous = cached(path);
    if (previous && cached(keyPath)?.toString() === key(previous)) return;
    const { default: subsetFont } = await import("subset-font");
    const bytes = await subsetFont(
      source,
      String.fromCodePoint(...points),
      options,
    );
    const face = parse(bytes);
    assert.deepEqual(new Set(face.characterSet), new Set(points));
    assert.deepEqual(face.variationAxes.wght, original.variationAxes.wght);
    return { path, bytes, keyPath, digest: key(bytes) };
  }

  const subsets = [await subset(menuFile, menu), await subset(gameFile, game)];
  const mapping = `${JSON.stringify(
    { menu: ranges(menu), game: ranges(game), remaining: ranges(remaining) },
    null,
    2,
  )}\n`;
  for (const item of subsets) {
    if (!item) continue;
    writeFileSync(item.path, item.bytes);
    writeFileSync(item.keyPath, item.digest);
    console.log("生成字体", item.path, item.bytes.length, "字节");
  }
  if (cached(mappingFile)?.toString() !== mapping)
    writeFileSync(mappingFile, mapping);
  const inputsFiles = [
    sourcePath,
    "pnpm-lock.yaml",
    "scripts/vite/web-fonts.ts",
    "scripts/font-text.ts",
    ...dependencies.map((file) => normalizePath(relative(process.cwd(), file))),
  ];
  writeFileSync(
    manifest,
    [fingerprint(inputsFiles), ...inputsFiles].join("\n"),
  );
  return inputsFiles;
}

export function webFonts(): Plugin {
  let dependencies = new Set<string>();
  async function refresh() {
    const files = await generate();
    dependencies = new Set(files.map((file) => normalizePath(resolve(file))));
  }
  return {
    name: "web-fonts",
    apply: (_, env) => !env.isPreview,
    async buildStart() {
      await refresh();
      for (const file of dependencies) this.addWatchFile(file);
    },
    async hotUpdate({ file }) {
      if (this.environment.name !== "client") return;
      if (dependencies.has(file) || file.includes("/packages/data/src/"))
        await refresh();
    },
  };
}
