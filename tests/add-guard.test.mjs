// The installer turns the challenge's own runtime into this repo's guarded runtime.
import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { cpSync, mkdtempSync, readFileSync, existsSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const upstream = new URL("../upstream/skills/agentify-website/runtime/", import.meta.url).pathname;
const ours = new URL("../runtime/", import.meta.url).pathname;
const installer = new URL("../scripts/add-guard.mjs", import.meta.url).pathname;

test("add-guard: patches a clean runtime to match ours, copies the guard, and runs twice safely", { skip: !existsSync(upstream) && "no upstream checkout" }, () => {
  const site = mkdtempSync(join(tmpdir(), "wg-site-"));
  cpSync(upstream, join(site, "runtime"), { recursive: true });
  execFileSync("node", [installer, site]);
  for (const f of ["engine.js", "runner.js", "index.js"]) {
    assert.equal(readFileSync(join(site, "runtime", f), "utf8"), readFileSync(join(ours, f), "utf8"), f);
  }
  assert.ok(existsSync(join(site, "guard", "withhuman-guard.js")));
  assert.match(execFileSync("node", [installer, site]).toString(), /already there/);
});

test("add-guard: changes nothing when the runtime does not match", { skip: !existsSync(upstream) && "no upstream checkout" }, () => {
  const site = mkdtempSync(join(tmpdir(), "wg-site-"));
  cpSync(upstream, join(site, "runtime"), { recursive: true });
  const runner = join(site, "runtime", "runner.js");
  writeFileSync(runner, readFileSync(runner, "utf8").replace("export async function dispatchToolCall(", "export async function dispatchToolCallRenamed("));
  const engineBefore = readFileSync(join(site, "runtime", "engine.js"), "utf8");
  assert.throws(() => execFileSync("node", [installer, site], { stdio: "pipe" }));
  assert.equal(readFileSync(join(site, "runtime", "engine.js"), "utf8"), engineBefore);
});
