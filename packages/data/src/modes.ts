import type { 模式定义 } from "@gec/dsl/types/modes";
import { indexTemplates } from "./templates";

const 大厅顺序 = [
  "训练模式",
  "故事模式",
  "单挑模式",
  "弑神模式",
  "身份模式",
  "国战模式",
] as const;

export const modeTemplates = indexTemplates(
  import.meta.glob<模式定义>("./modes/**/*.ts", {
    eager: true,
    import: "default",
  }),
);

const remaining = new Set(modeTemplates.keys());
for (const name of 大厅顺序) {
  if (!remaining.delete(name))
    throw new Error(`大厅顺序中存在未知或重复模式：${name}`);
}
export const lobbyModes = [...大厅顺序, ...remaining] as const;
