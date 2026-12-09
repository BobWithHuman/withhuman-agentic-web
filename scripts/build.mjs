// Build the five sites for hosting: copy each into dist/<site>, with runtime/ and guard/
// as real files, the local origins replaced by the hosted ones, and the networks rebuilt
// with the skill's build_network.mjs.
//
//   node scripts/build.mjs deploy.json
// deploy.json: { "guesthouse": "https://…", "harbor": "https://…", "pizza": "https://…", "market": "https://…" }
import { cp, readFile, writeFile, rm, readdir, stat } from "node:fs/promises";
import { execFileSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";

const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const config = JSON.parse(await readFile(path.resolve(process.argv[2] || "deploy.json"), "utf8"));
const LOCAL = {
  guesthouse: "http://127.0.0.1:8080",
  harbor: "http://localhost:8081",
  pizza: "http://[::1]:8083",
  market: "http://localhost:8084",
  home: "http://localhost:8085",
};
const NETWORK = {
  guesthouse: "tidewhistle_guesthouse",
  harbor: "marrow_point_harbor_tours",
  pizza: "little_oven_pizza",
  market: "quay_night_market",
  home: "withhuman_guard",
};
for (const site of Object.keys(LOCAL)) {
  if (!/^https:\/\/[^/]+$/.test(config[site] || "")) throw new Error(`deploy.json needs an https origin, no path, for ${site}`);
}
// The other local spellings the examples use for the same origins.
const ALIASES = [["http://localhost:8080", "guesthouse"], ["http://[::1]:8080", "guesthouse"], ["http://127.0.0.1:8081", "harbor"], ["http://[::1]:8081", "harbor"], ["http://localhost:8083", "pizza"], ["http://127.0.0.1:8083", "pizza"], ["http://[::1]:8084", "market"], ["http://127.0.0.1:8084", "market"], ["http://127.0.0.1:8085", "home"], ["http://[::1]:8085", "home"]];

function rewrite(text) {
  for (const [site, local] of Object.entries(LOCAL)) text = text.split(local).join(config[site]);
  for (const [local, site] of ALIASES) text = text.split(local).join(config[site]);
  return text;
}

async function* files(dir) {
  for (const name of await readdir(dir)) {
    const full = path.join(dir, name);
    const info = await stat(full);
    if (info.isDirectory()) yield* files(full);
    else yield full;
  }
}

const dist = path.join(repo, "dist");
await rm(dist, { recursive: true, force: true });
for (const site of Object.keys(LOCAL)) {
  const out = path.join(dist, site);
  await cp(path.join(repo, "sites", site), out, { recursive: true, dereference: true, filter: (src) => !src.includes(`${path.sep}tests`) && !src.endsWith(".DS_Store") });
  for await (const file of files(out)) {
    if (!/\.(hocon|json|js|html|md)$/.test(file) || file.includes(`${path.sep}runtime${path.sep}`) || file.includes(`${path.sep}guard${path.sep}`)) continue;
    const text = await readFile(file, "utf8");
    const next = rewrite(text);
    if (next !== text) await writeFile(file, next);
  }
  const hocon = path.join(out, `${NETWORK[site]}.hocon`);
  execFileSync(process.execPath, [path.join(repo, "upstream/skills/agentify-website/scripts/build_network.mjs"), hocon, "--manifest", path.join(out, "agent-manifest.json"), "--runtime", path.join(out, "runtime")], { stdio: ["ignore", "ignore", "inherit"] });
  // Static host headers (Vercel): CORS on the public agent files, CSP on the sandbox worker.
  const cors = [{ key: "Access-Control-Allow-Origin", value: "*" }, { key: "Cache-Control", value: "no-cache" }];
  const pub = ["/agent-manifest.json", "/links.json", "/agent-mcp.json", `/${NETWORK[site]}.network.json`, "/.well-known/:file*"];
  await writeFile(path.join(out, "vercel.json"), JSON.stringify({
    cleanUrls: false,
    headers: [
      ...pub.map(source => ({ source, headers: cors })),
      { source: "/runtime/sandbox-worker.js", headers: [{ key: "Content-Security-Policy", value: "default-src 'none'; script-src blob:; connect-src 'none'; worker-src 'none'" }] },
    ],
  }, null, 2));
  console.log(`${site.padEnd(11)} ${config[site]}  -> dist/${site}`);
}
