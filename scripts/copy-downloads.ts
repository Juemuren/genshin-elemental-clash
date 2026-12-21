import { copyFile, mkdir } from "node:fs/promises";

await mkdir("dist/downloads", { recursive: true });
for (const [id, title] of Object.entries({
  archives: "游戏图鉴",
  rules: "游戏规则",
  deck: "实体卡套装",
})) {
  await copyFile(
    `artifacts/print/原神杀-${title}.pdf`,
    `dist/downloads/${id}.pdf`,
  );
}
