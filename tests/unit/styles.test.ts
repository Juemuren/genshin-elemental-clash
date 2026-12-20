import { expect, test } from "vitest";
import { unsafeSelectors } from "../check-styles";

test("检查嵌套样式、JSX 和模板中的 Emotion 子元素选择器", () => {
  const issues = unsafeSelectors(
    "sample.tsx",
    [
      'const menu = styled.div({ "img:nth-child(2)": {} });',
      'const item = <div css={{ "&:hover": { "& > :first-child": {} } }} />;',
      "const panel = css`span:nth-last-child(2) { color: red; }`;",
    ].join("\n"),
  );
  expect(issues).toHaveLength(3);
  expect(issues[0]).toContain("sample.tsx:1:");
  expect(issues[1]).toContain("sample.tsx:2:");
  expect(issues[2]).toContain("sample.tsx:3:");
});

test("允许按类型选择元素，忽略定位器和普通字符串", () => {
  expect(
    unsafeSelectors(
      "sample.tsx",
      `
    const style = css({ "img:nth-of-type(2)": {}, "& > span:first-of-type": {} });
    page.locator("article > :first-child");
    const data = { text: ":nth-child(2)" };
  `,
    ),
  ).toEqual([]);
});
