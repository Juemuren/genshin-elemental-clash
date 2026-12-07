import { indexTemplates } from "./templates";
import type { 模式定义 } from "./types/modes";

export const modeTemplates = indexTemplates(
  import.meta.glob<模式定义>("./modes/**/*.ts", {
    eager: true,
    import: "default",
  }),
);
