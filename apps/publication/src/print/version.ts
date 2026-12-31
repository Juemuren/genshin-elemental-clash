import { execFileSync } from "node:child_process";
import { version } from "../../../../package.json";

function coverVersion() {
  try {
    const commit = execFileSync("git", ["rev-parse", "--short", "HEAD"], {
      encoding: "utf8",
      stdio: ["ignore", "pipe", "ignore"],
    }).trim();
    return `${version} · ${commit}`;
  } catch {
    return version;
  }
}

export const printVersion = coverVersion();
