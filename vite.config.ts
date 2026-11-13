import { defineConfig, loadEnv, type Plugin } from "vite";
import react from "@vitejs/plugin-react";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";

/** In development, serve /api/* with the same handlers Vercel runs in production. */
function devApi(): Plugin {
  return {
    name: "stackyard-dev-api",
    apply: "serve",
    configureServer(server) {
      server.middlewares.use(async (req, res, next) => {
        const url = req.url ?? "";
        if (!url.startsWith("/api/")) return next();
        try {
          const path = url.split("?")[0]!;
          const chunks: Buffer[] = [];
          for await (const c of req) chunks.push(c as Buffer);
          const headers = new Headers();
          for (const [k, v] of Object.entries(req.headers)) if (typeof v === "string") headers.set(k, v);
          const request = new Request(`http://${req.headers.host ?? "localhost"}${url}`, { method: req.method, headers, body: req.method === "GET" || req.method === "HEAD" ? undefined : Buffer.concat(chunks) });
          const route = path === "/api/status" ? { file: "/api/status.ts", method: "GET" } : path === "/api/generate" ? { file: "/api/generate.ts", method: "POST" } : path === "/api/draw" ? { file: "/api/draw.ts", method: "POST" } : path === "/api/music" ? { file: "/api/music.ts", method: "GET" } : null;
          if (!route || req.method !== route.method) {
            res.statusCode = route ? 405 : 404;
            return res.end("Not found");
          }
          const mod = (await server.ssrLoadModule(route.file)) as Record<string, (r: Request) => Promise<Response>>;
          const fn = mod[route.method]!;          const response = await fn(request);
          res.statusCode = response.status;
          response.headers.forEach((v, k) => res.setHeader(k, v));
          res.end(Buffer.from(await response.arrayBuffer()));
        } catch (e) {
          res.statusCode = 500;
          res.end(JSON.stringify({ ok: false, code: "unavailable", message: "The local AI function failed: " + (e as Error).message }));
        }
      });
    },
  };
}

/**
 * Social cards and the canonical link need the site's full address. It comes from SITE_URL, or on Vercel from the
 * production domain Vercel provides (VERCEL_PROJECT_PRODUCTION_URL). Without either (local builds) the links stay
 * relative, which is fine for the page itself; only link previews need the full address.
 */
function siteUrl(env: Record<string, string>): Plugin {
  const raw = env.SITE_URL || process.env.SITE_URL || (process.env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}` : "");
  const url = raw.replace(/\/+$/, "");
  return {
    name: "stackyard-site-url",
    transformIndexHtml: (html) => html.replaceAll("%SITE_URL%", url),
    // robots.txt and sitemap.xml must give absolute addresses, so the copies in the build get the same fill-in
    closeBundle() {
      for (const name of ["robots.txt", "sitemap.xml"]) {
        const file = resolve(process.cwd(), "dist", name);
        if (existsSync(file)) writeFileSync(file, readFileSync(file, "utf8").replaceAll("%SITE_URL%", url));
      }
    },
  };
}

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), "");
  // the API handlers read process.env, so make .env.local visible to them in development
  for (const [k, v] of Object.entries(env)) if (process.env[k] === undefined) process.env[k] = v;
  return {
    plugins: [react(), devApi(), siteUrl(env)],
  };
});

