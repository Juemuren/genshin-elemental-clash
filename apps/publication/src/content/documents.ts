import { readBook, updateBook } from "@gec/markdown";
import { type Example, imageRegions } from "../deck";
import { archiveRegions } from "./catalog";

function generate(source: string, file: string, regions: Map<string, string>) {
  regions.set("toc", "");
  const draft = updateBook(source, file, regions);
  const { sections } = readBook(draft, file, { hideComments: true });
  const toc = sections.map(
    ({ title, level, anchor }) =>
      `${"  ".repeat(level - 1)}- [${title}](#${anchor})`,
  );
  regions.set("toc", toc.join("\n"));
  return updateBook(source, file, regions);
}

export function archive(source: string) {
  return generate(source, "archives.md", archiveRegions());
}
export function rulesWithImages(source: string, files: Map<string, Example>) {
  return generate(source, "rules.md", imageRegions(files));
}
