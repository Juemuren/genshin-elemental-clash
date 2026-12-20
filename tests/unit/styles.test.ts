import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { expect, test } from "vitest";

test("Biome 只报告样式键和 Emotion 模板中的子元素选择器", ({
  onTestFinished,
}) => {
  mkdirSync(".tmp", { recursive: true });
  const dir = mkdtempSync(".tmp/styles-");
  onTestFinished(() => rmSync(dir, { recursive: true }));
  writeFileSync(
    join(dir, "biome.json"),
    JSON.stringify({
      root: false,
      plugins: [resolve("tests/emotion-selectors.grit")],
      linter: { rules: { preset: "none" } },
    }),
  );
  const file = join(dir, "sample.tsx");
  writeFileSync(
    file,
    [
      'const menu = styled.div({ "img:nth-child(2)": {} });',
      'const item = <div css={{ "&:hover": { "& > :first-child": {} } }} />;',
      "const panel = css`span:nth-last-child(2) { color: red; }`;",
      'const style = css({ "img:nth-of-type(2)": {}, "& > span:first-of-type": {} });',
      'page.locator("article > :first-child");',
      'const data = { text: ":nth-child(2)" };',
    ].join("\n"),
  );
  const result = spawnSync(
    process.execPath,
    [
      resolve("node_modules/@biomejs/biome/bin/biome"),
      "lint",
      "--reporter=json",
      "--config-path",
      join(dir, "biome.json"),
      file,
    ],
    { encoding: "utf8" },
  );
  expect(result.status, result.stderr).toBe(1);
  const { diagnostics } = JSON.parse(result.stdout);
  expect(diagnostics).toMatchObject(
    [1, 2, 3].map((line) => ({
      category: "plugin",
      severity: "error",
      location: { start: { line } },
    })),
  );
});
