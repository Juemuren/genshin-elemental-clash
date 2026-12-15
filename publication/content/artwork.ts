import { readFileSync } from "node:fs";
import { join } from "node:path";

export function artwork(image?: string) {
  if (!image) return "";
  try {
    const data = readFileSync(join("assets/resources", image), "base64");
    return `data:image/png;base64,${data}`;
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return "";
    throw error;
  }
}
