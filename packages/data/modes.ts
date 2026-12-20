import type { 模式定义 } from "@gec/dsl/types/modes";
import { 大厅顺序 } from "./modes/大厅顺序";
import { indexTemplates } from "./templates";

export const modeTemplates = indexTemplates(
  import.meta.glob<模式定义>(["./modes/**/*.ts", "!./modes/大厅顺序.ts"], {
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
