// Serves dist/ the way Vercel will: the rewrites, clean URLs, the 404 page and every header from vercel.json
// (including the Content Security Policy), so the built site can be checked locally before it ships.
// /api/* is not served here. Run: node scripts/serve-dist.mjs [port]   (default 4173)
import { createServer } from "node:http";
import { readFileSync, existsSync, statSync } from "node:fs";
import { extname, join, normalize } from "node:path";

const cfg = JSON.parse(readFileSync("vercel.json", "utf8"));
const ROOT = "dist";
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".css": "text/css", ".png": "image/png", ".webp": "image/webp", ".svg": "image/svg+xml", ".wav": "audio/wav", ".woff2": "font/woff2", ".woff": "font/woff", ".txt": "text/plain; charset=utf-8", ".xml": "application/xml", ".webmanifest": "application/manifest+json", ".json": "application/json", ".md": "text/markdown" };
const toRe = (src) => new RegExp("^" + src.replace(/\(\.\*\)/g, "(.*)").replace(/\./g, "\\.").replace(/\\\.\*/g, ".*") + "$");

createServer((req, res) => {
  const path = decodeURIComponent((req.url ?? "/").split("?")[0]);
  for (const h of cfg.headers ?? []) if (toRe(h.source).test(path)) for (const { key, value } of h.headers) res.setHeader(key, value);
  let file = path;
  for (const r of cfg.rewrites ?? []) if (toRe(r.source).test(path)) file = r.destination;
  if (file === "/") file = "/index.html";
  let full = normalize(join(ROOT, file));
  if (!full.startsWith(normalize(ROOT))) return res.writeHead(400).end();
  if (!existsSync(full) && existsSync(full + ".html")) full += ".html";
  if (!existsSync(full) || statSync(full).isDirectory()) {
    res.writeHead(404, { "Content-Type": TYPES[".html"] });
    return res.end(readFileSync(join(ROOT, "404.html")));
  }
  res.writeHead(200, { "Content-Type": TYPES[extname(full)] ?? "application/octet-stream" });
  res.end(readFileSync(full));
}).listen(Number(process.argv[2] ?? 4173), () => console.log(`dist on http://localhost:${process.argv[2] ?? 4173}`));
