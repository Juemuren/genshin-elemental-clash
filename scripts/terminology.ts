import { execFileSync } from "node:child_process";
import { existsSync, lstatSync, readFileSync, writeFileSync } from "node:fs";
import { parseArgs } from "node:util";

const replacements = new Map([["其他", "其它"]]);
const {
  values: { staged, fix, markdown },
} = parseArgs({
  options: {
    staged: { type: "boolean" },
    fix: { type: "boolean" },
    markdown: { type: "boolean" },
  },
});
if (staged && fix) throw new Error("暂存区仅支持检查");

function git(...args: string[]) {
  return execFileSync("git", args, {
    encoding: "utf8",
    maxBuffer: 16 * 1024 * 1024,
  });
}

const paths = staged
  ? git("diff", "--cached", "--name-only", "--diff-filter=ACMRT", "-z")
  : git("ls-files", "--cached", "--others", "--exclude-standard", "-z");

let count = 0;
let files = 0;
for (const path of paths.split("\0")) {
  if (!path || path === "scripts/terminology.ts") continue;
  if (markdown && !/\.md$/i.test(path)) continue;
  if (
    !/\.(?:[cm]?[jt]sx?|jsonc?|mdx?|css|html|svg|ya?ml|toml|txt|grit|gitignore|gitattributes|sh|ps1)$/i.test(
      path,
    )
  )
    continue;
  if (!staged && (!existsSync(path) || !lstatSync(path).isFile())) continue;
  const source = staged ? git("show", `:${path}`) : readFileSync(path, "utf8");
  let result = source;
  for (const [word, replacement] of replacements) {
    if (!result.includes(word)) continue;
    result = result.replaceAll(word, (_, offset: number) => {
      count++;
      if (!fix) {
        const prefix = source.slice(0, offset);
        const line = prefix.split("\n").length;
        const column = offset - prefix.lastIndexOf("\n");
        console.error(
          `${path}:${line}:${column} 请将「${word}」改为「${replacement}」`,
        );
      }
      return replacement;
    });
  }
  if (result === source) continue;
  files++;
  if (fix) writeFileSync(path, result);
}

if (count) {
  console.log(
    `${fix ? "已修复" : "发现"} ${files} 个文件中的 ${count} 处用词问题`,
  );
  if (!fix) {
    console.error("运行 pnpm format:terminology 修复工作区文件");
    process.exitCode = 1;
  }
}
