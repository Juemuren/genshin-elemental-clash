import type { 关卡定义 } from "@gec/dsl/types/stories";
import { reactionTemplates } from "./templates/reactions";

export const stories = Object.values(
  import.meta.glob<关卡定义>("./stories/**/*.ts", {
    eager: true,
    import: "default",
  }),
).sort((a, b) => a.编号.localeCompare(b.编号, "en", { numeric: true }));
const ids = new Set<string>();
for (const level of stories) {
  if (
    ids.has(level.编号) ||
    level.通关条件.some(
      (c) =>
        c.类型 === "触发元素反应" && !Object.hasOwn(reactionTemplates, c.反应),
    )
  )
    throw new Error(`关卡编号重复或反应无效：${level.编号}`);
  ids.add(level.编号);
}
