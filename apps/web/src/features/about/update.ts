import { z } from "zod";

const buildSchema = z.object({
  version: z.string(),
  commit: z.string().nullable(),
});

export type Build = z.infer<typeof buildSchema>;

declare const __BUILD__: Build;
export const currentBuild = __BUILD__;

export function parseBuild(data: unknown): Build {
  return buildSchema.parse(data);
}

export const buildLabel = (build: Build) =>
  build.commit ? `v${build.version} · ${build.commit}` : `v${build.version}`;

export const differentBuild = (left: Build, right: Build) =>
  left.version !== right.version || left.commit !== right.commit;

export async function requestLatestBuild(): Promise<Build> {
  const response = await fetch("./version.json", {
    cache: "no-store",
    signal: AbortSignal.timeout(5_000),
  });
  if (!response.ok) {
    throw new Error(`version request failed: ${response.status}`);
  }
  return parseBuild(await response.json());
}
