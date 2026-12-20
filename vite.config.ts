import { defineConfig, type Plugin } from "vite";
import type { IncomingMessage, ServerResponse } from "node:http";

function pilarApiPlugin(): Plugin {
  return {
    name: "pilar-local-api",
    configureServer(server) {
      server.middlewares.use(async (req, res, next) => {
        const pathname = new URL(req.url || "/", "http://localhost").pathname;
        try {
          if (pathname === "/api/sync") {
            const mod = (await server.ssrLoadModule("/api/sync.ts")) as {
              default: (
                req: IncomingMessage,
                res: ServerResponse,
              ) => Promise<void>;
            };
            await mod.default(req, res);
            return;
          }
          if (pathname === "/api/ai") {
            const mod = (await server.ssrLoadModule("/api/ai.ts")) as {
              default: (
                req: IncomingMessage,
                res: ServerResponse,
              ) => Promise<void>;
            };
            await mod.default(req, res);
            return;
          }
          if (pathname === "/api/finance") {
            const mod = (await server.ssrLoadModule("/api/finance.ts")) as {
              default: (
                req: IncomingMessage,
                res: ServerResponse,
              ) => Promise<void>;
            };
            await mod.default(req, res);
            return;
          }
        } catch (err) {
          res.statusCode = 500;
          res.setHeader("Content-Type", "application/json; charset=utf-8");
          res.end(
            JSON.stringify({
              error: err instanceof Error ? err.message : "Error interno API.",
            }),
          );
          return;
        }
        next();
      });
    },
  };
}

export default defineConfig({
  plugins: [pilarApiPlugin()],
});
