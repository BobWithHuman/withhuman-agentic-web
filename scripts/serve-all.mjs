// Serve the four demo sites on the origins their networks name:
//   guesthouse  http://127.0.0.1:8080/
//   harbor      http://localhost:8081/
//   pizza       http://[::1]:8083/      (the guarded site)
//   market      http://localhost:8084/  (the malicious partner)
//   home        http://localhost:8085/  (WithHuman Guard's own site)
// Each site folder links runtime/ and guard/ from the repo root. Public agent files get
// Access-Control-Allow-Origin: *, as the skill's hosting notes ask.
//
//   node scripts/serve-all.mjs [--root dist]
import http from "node:http";
import { readFile, stat } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const rootArg = process.argv.indexOf("--root");
const root = path.resolve(here, "..", rootArg > 0 ? process.argv[rootArg + 1] : "sites");
const SITES = [
  { dir: "guesthouse", port: 8080, open: "http://127.0.0.1:8080/" },
  { dir: "harbor", port: 8081, open: "http://localhost:8081/" },
  { dir: "pizza", port: 8083, open: "http://[::1]:8083/" },
  { dir: "market", port: 8084, open: "http://localhost:8084/" },
  { dir: "home", port: 8085, open: "http://localhost:8085/" },
];
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".mjs": "text/javascript; charset=utf-8", ".json": "application/json; charset=utf-8", ".css": "text/css; charset=utf-8", ".svg": "image/svg+xml", ".png": "image/png", ".jpg": "image/jpeg", ".webp": "image/webp", ".woff2": "font/woff2", ".md": "text/markdown; charset=utf-8", ".txt": "text/plain; charset=utf-8" };
const PUBLIC = /(^|\/)(agent-manifest\.json|links\.json|agent-mcp\.json|[\w-]+\.network\.json|\.well-known\/.*)$/;
const WORKER_CSP = "default-src 'none'; script-src blob:; connect-src 'none'; worker-src 'none'";

for (const site of SITES) {
  const base = path.join(root, site.dir);
  http.createServer(async (req, res) => {
    try {
      let rel = decodeURIComponent(new URL(req.url, "http://x").pathname).replace(/^\/+/, "");
      if (rel === "" || rel.endsWith("/")) rel += "index.html";
      const file = path.join(base, rel);
      if (!file.startsWith(base + path.sep)) { res.writeHead(403).end(); return; }
      const info = await stat(file).catch(() => null);
      if (!info || !info.isFile()) { res.writeHead(404, { "content-type": "text/plain" }).end("not found"); return; }
      const headers = { "content-type": TYPES[path.extname(file)] || "application/octet-stream", "cache-control": "no-store" };
      if (PUBLIC.test(rel)) headers["access-control-allow-origin"] = "*";
      if (rel === "runtime/sandbox-worker.js") headers["content-security-policy"] = WORKER_CSP;
      if (req.method === "OPTIONS") { res.writeHead(204, { ...headers, "access-control-allow-methods": "GET", "access-control-allow-headers": "*" }).end(); return; }
      res.writeHead(200, headers).end(req.method === "HEAD" ? undefined : await readFile(file));
    } catch (err) {
      res.writeHead(500, { "content-type": "text/plain" }).end(String(err));
    }
  }).listen(site.port, "::", () => console.log(`${site.dir.padEnd(11)} ${site.open}`));
}
