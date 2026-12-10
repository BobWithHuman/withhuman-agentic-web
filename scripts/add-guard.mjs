#!/usr/bin/env node
// Adds WithHuman Guard to a site built with the agentify-website runtime.
//
//   npx github:BobWithHuman/withhuman-agentic-web#v0.3.1 path/to/site
//
// Copies the guard modules into path/to/site/guard. The runtime is left as it is: the
// guard attaches to the booted engine from outside (guard/attach.js).
//
//   npx github:BobWithHuman/withhuman-agentic-web#v0.3.1 path/to/site --patch
//
// Also applies guard/runtime.patch to path/to/site/runtime, for a model that should read
// the guard's own note when a request is held back. It changes nothing if any hunk does
// not match, and skips a runtime that already has the hooks.
import { readFileSync, writeFileSync, existsSync, mkdirSync, copyFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const repo = resolve(here, "..");
const argv = process.argv.slice(2);
const usePatch = argv.includes("--patch");
const site = resolve(argv.find(a => !a.startsWith("--")) || ".");
const runtime = existsSync(join(site, "runtime", "engine.js")) ? join(site, "runtime") : site;
if (!existsSync(join(runtime, "engine.js"))) {
  console.error(`No runtime/engine.js under ${site}. Pass the site folder that holds runtime/.`);
  process.exit(1);
}

// A small unified-diff applier: each hunk's old lines must appear once, in order.
export function applyPatch(patch, read) {
  const out = new Map();
  for (const part of patch.split(/^--- a\//m).slice(1)) {
    const file = part.slice(0, part.indexOf("\n"));
    let text = out.get(file) ?? read(file);
    for (const hunk of part.split(/^@@[^\n]*\n/m).slice(1)) {
      const lines = hunk.replace(/\n$/, "").split("\n").filter(l => !l.startsWith("\\"));
      const before = lines.filter(l => l[0] === " " || l[0] === "-").map(l => l.slice(1)).join("\n");
      const after = lines.filter(l => l[0] === " " || l[0] === "+").map(l => l.slice(1)).join("\n");
      const at = text.indexOf(before);
      if (at < 0 || text.indexOf(before, at + 1) >= 0) throw new Error(`${file}: a hook's surrounding lines were not found once. This runtime version differs from the one the patch was made for.`);
      text = text.slice(0, at) + after + text.slice(at + before.length);
    }
    out.set(file, text);
  }
  return out;
}

if (usePatch) {
  const marker = "Changed by WithHuman Guard";
  const runner = readFileSync(join(runtime, "runner.js"), "utf8");
  if (runner.includes(marker) && !runner.includes("judgeRequest")) {
    console.error(`${runtime}: has hooks from an older version. Put back the challenge's runtime files (engine.js, runner.js, index.js) and run this again.`);
    process.exit(1);
  } else if (runner.includes(marker)) {
    console.log(`${runtime}: hooks already there.`);
  } else {
    const patch = readFileSync(join(repo, "guard", "runtime.patch"), "utf8").replace(/^\+\+\+ [^\n]*\n/gm, "");
    let files;
    try { files = applyPatch(patch, f => readFileSync(join(runtime, f), "utf8")); }
    catch (e) { console.error(e.message); process.exit(1); }
    for (const [f, text] of files) writeFileSync(join(runtime, f), text);
    console.log(`${runtime}: added the guard hooks to ${[...files.keys()].join(", ")}.`);
  }
}

const dest = join(site, "guard");
mkdirSync(dest, { recursive: true });
for (const f of ["withhuman-guard.js", "attach.js", "guard-panel.js", "guard-panel.css", "withhuman.png"]) copyFileSync(join(repo, "guard", f), join(dest, f));
console.log(`${dest}: copied the guard modules.${usePatch ? "" : " The runtime was not changed."}

Then, in the script that boots the runtime:

  import { WithHumanGuard } from "./guard/withhuman-guard.js";
  import { mountGuardPanel } from "./guard/guard-panel.js";
  const guard = new WithHumanGuard({ mode: "enforce", siteOrigin: location.origin });
  mountGuardPanel(guard, { siteLabel: document.title });
${usePatch
    ? `  await boot("#agent-app", { originUrl, sandboxWorkerUrl, guard });`
    : `  const { engine } = await boot("#agent-app", { originUrl, sandboxWorkerUrl });
  const { attachGuard } = await import("./guard/attach.js");
  attachGuard(engine, guard);`}`);
