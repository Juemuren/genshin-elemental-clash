import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import type { Plugin } from "vite";

interface Build {
  version: string;
  commit: string | null;
}

function readCommit() {
  try {
    const commit = execFileSync("git", ["rev-parse", "--short", "HEAD"], {
      encoding: "utf8",
      stdio: ["ignore", "pipe", "ignore"],
    }).trim();
    return commit || null;
  } catch {
    return null;
  }
}

export function buildInfo(): Plugin {
  const build: Build = {
    version: (
      JSON.parse(readFileSync("package.json", "utf8")) as { version: string }
    ).version,
    commit: readCommit(),
  };

  const body = JSON.stringify(build);
  return {
    name: "app-build",
    config: () => ({ define: { __BUILD__: body } }),
    configureServer(server) {
      server.middlewares.use((request, response, next) => {
        if (request.url?.split("?")[0] !== "/version.json") return next();
        response.setHeader("Content-Type", "application/json");
        response.setHeader("Cache-Control", "no-store");
        response.end(body);
      });
    },
    generateBundle() {
      this.emitFile({ type: "asset", fileName: "version.json", source: body });
    },
  };
}
