import { readBook } from "@gec/markdown";
import archiveText from "../../../../docs/user/archives.md?raw";
import ruleText from "../../../../docs/user/rules.md?raw";

export const rules = readBook(ruleText, "rules.md");
export const archives = readBook(archiveText, "archives.md");
const special = rules.sections.find(
  (s) => s.level === 1 && s.title === "特殊规则",
);
if (!special) throw new Error("规则缺少特殊规则章节");
export const modes = rules.sections.filter(
  (s) => s.parent === special && s.level === 2,
);
