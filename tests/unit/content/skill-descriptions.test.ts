import { expect, test } from "vitest";
import { skillTemplates } from "../../../data/templates";
import archives from "../../../docs/user/archives.md?raw";

const entries = archives.split(/\r?\n/);

test.each(
  Array.from(skillTemplates, ([name, template]) => ({
    name,
    description: template.描述,
  })),
)("$name 的技能描述与图鉴原文一致", ({ name, description }) => {
  expect(entries).toContain(`【${name}】：${description}`);
});
