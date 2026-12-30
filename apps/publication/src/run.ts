import { createServer } from "vite";

const server = await createServer({
  configFile: false,
  optimizeDeps: { noDiscovery: true },
  appType: "custom",
  server: { middlewareMode: true, hmr: false, watch: null },
});
try {
  const { generate } = await server.ssrLoadModule(
    "/apps/publication/src/main.ts",
  );
  await generate(process.argv[2], process.argv.includes("--art"));
} finally {
  await server.close();
}
