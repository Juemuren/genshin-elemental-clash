import type { ProgressMode } from "./evaluation-options.ts";
export type Runtime = typeof import("@gec/web/evaluation");

export async function withEvaluation(run: (runtime: Runtime) => Promise<void>) {
  const { createServer } = await import("vite");
  const server = await createServer({
    configFile: false,
    optimizeDeps: { noDiscovery: true },
    appType: "custom",
    server: { middlewareMode: true, ws: false, hmr: false, watch: null },
  });
  try {
    const runtime = (await server.ssrLoadModule(
      "@gec/web/evaluation",
    )) as Runtime;
    await run(runtime);
  } finally {
    await server.close();
  }
}

type Step = NonNullable<Parameters<Runtime["playTrial"]>[0]["onProgress"]>;
export function decisionProgress(
  mode: ProgressMode,
  report: Step,
): Step | undefined {
  if (mode === "game") return;
  let lastRound: number | undefined;
  return (step) => {
    if (mode === "round" && step.decisions !== 0 && step.round === lastRound)
      return;
    lastRound = step.round;
    report(step);
  };
}
