import { expect, test } from "vitest";
import {
  buildLabel,
  currentBuild,
  differentBuild,
  parseBuild,
} from "../../src/ui/components/About/update";

test("页面注入的构建信息符合版本文件格式", () => {
  expect(parseBuild(currentBuild)).toEqual(currentBuild);
});

test("版本标签在缺少提交号时只显示版本号", () => {
  expect(buildLabel({ version: "0.1.0", commit: "dbab917" })).toBe(
    "v0.1.0 · dbab917",
  );
  expect(buildLabel({ version: "0.1.0", commit: null })).toBe("v0.1.0");
});

test("版本号或提交号不同都视为另一个构建", () => {
  const current = { version: "0.1.0", commit: "dbab917" };
  expect(differentBuild({ version: "0.1.0", commit: "dbab917" }, current)).toBe(
    false,
  );
  expect(differentBuild({ version: "0.1.0", commit: "193129a" }, current)).toBe(
    true,
  );
  expect(differentBuild({ version: "0.2.0", commit: "dbab917" }, current)).toBe(
    true,
  );
  expect(
    differentBuild(
      { version: "0.1.0", commit: null },
      { ...current, commit: null },
    ),
  ).toBe(false);
});

test("拒绝缺少提交号字段的版本文件", () => {
  expect(parseBuild({ version: "0.1.0", commit: "dbab917" })).toEqual({
    version: "0.1.0",
    commit: "dbab917",
  });
  expect(() => parseBuild({ version: "0.1.0" })).toThrow();
  expect(() => parseBuild({ version: "0.1.0", commit: 7 })).toThrow();
  expect(() => parseBuild(null)).toThrow();
});
