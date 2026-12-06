import { expect, test } from "vitest";
import archives from "../../../docs/user/archives.md?raw";
import { skillText } from "../../../src/content/skills";

const entries = archives.split(/\r?\n/);

test.each(Object.values(skillText))(
  "$name 的技能描述与图鉴原文一致",
  ({ name, description }) => {
    expect(entries).toContain(`【${name}】：${description}`);
  },
);
