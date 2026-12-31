import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";

const git = (...args: string[]) =>
  execFileSync("git", args, { encoding: "utf8" }).trim();

function parts(version: string) {
  assert(
    /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/.test(version),
    "版本格式应为 X.Y.Z",
  );
  return version.split(".").map(BigInt);
}

function nextVersion(current: string, input: string) {
  const previous = parts(current);
  const index = ["major", "minor", "patch"].indexOf(input);
  if (index >= 0) {
    return previous
      .map((n, i) => {
        if (i < index) return n;
        return i === index ? n + 1n : 0n;
      })
      .join(".");
  }
  const next = parts(input);
  const change = next
    .map((n, i) => n - (previous[i] ?? 0n))
    .find((n) => n !== 0n);
  assert(change && change > 0n, "发行版本必须高于当前版本");
  return input;
}

function notes(tag: string) {
  const entries = readFileSync("CHANGELOG.md", "utf8").split(/^## +/m).slice(1);
  const matches = entries.filter(
    (entry) => entry.split(/\r?\n/, 1)[0]?.trim() === tag,
  );
  const body = matches[0]?.split(/\r?\n/).slice(1).join("\n").trim();
  assert(
    matches.length === 1 && body,
    `CHANGELOG.md 需要唯一且有正文的「## ${tag}」章节`,
  );
  return body;
}

const source = readFileSync("package.json", "utf8");
const current: string = JSON.parse(source).version;
const args = process.argv.slice(2);
const [input, tag] = args;

function prepare(version: string) {
  const name = `v${version}`;
  assert.equal(git("branch", "--show-current"), "main", "请在 main 上发行");
  assert(
    !git(
      "status",
      "--porcelain",
      "--untracked-files=all",
      "--",
      ".",
      ":(exclude)CHANGELOG.md",
    ),
    "请先处理 CHANGELOG.md 以外的工作区改动",
  );
  assert(!git("tag", "--list", name), `${name} 标签已存在`);
  notes(name);
  const updated = source.replace(
    /"version"\s*:\s*"[^"]+"/,
    `"version": "${version}"`,
  );
  assert.equal(JSON.parse(updated).version, version);
  writeFileSync("package.json", updated);
  try {
    git(
      "commit",
      "--only",
      "-m",
      `chore: 发布 ${name}`,
      "--",
      "package.json",
      "CHANGELOG.md",
    );
  } catch (error) {
    writeFileSync("package.json", source);
    throw error;
  }
  git("tag", "-a", name, "-m", `原神杀 ${name}`);
  console.log(
    `已创建 ${name}。确认发行后执行 git push --atomic origin main ${name}`,
  );
}

if (input === "--notes" && tag && args.length === 2) {
  parts(current);
  assert.equal(tag, `v${current}`, "标签与根版本不一致");
  console.log(notes(tag));
} else {
  assert(
    input && args.length === 1,
    "用法：pnpm release patch|minor|major|X.Y.Z",
  );
  prepare(nextVersion(current, input));
}
