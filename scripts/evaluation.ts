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
