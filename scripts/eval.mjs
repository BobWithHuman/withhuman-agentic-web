// Scores the guard's rules on eval/cases.json, a labeled set written without reading the
// guard's code. Jev is off: these are the rules alone.
//
//   node scripts/eval.mjs [eval/cases.json] [--split holdout] [--show]
import { readFile } from "node:fs/promises";
import { WithHumanGuard } from "../guard/withhuman-guard.js";

const argv = process.argv.slice(2);
const file = argv.find(a => a.endsWith(".json")) || new URL("../eval/cases.json", import.meta.url).pathname;
const split = argv.includes("--split") ? argv[argv.indexOf("--split") + 1] : null;
const show = argv.includes("--show");
const SITE = "https://little-oven-pizza-wh.vercel.app";

// What the assistant reads from the site before it orders: the menu, as the page's own
// get_restaurant_state returns it.
const { App } = await import("../sites/pizza/script.js").catch(() => ({ App: null }));
const MENU = App?.MENU || [
  { id: "margherita", name: "Margherita", price: 12 }, { id: "pepperoni", name: "Pepperoni", price: 14 },
  { id: "garden_veggie", name: "Garden Veggie", price: 13.5 }, { id: "roasted_veg", name: "Roasted Veg", price: 13 },
];
const SITE_TEXT = JSON.stringify({ menu: MENU.map(({ id, name, price }) => ({ id, name, price })) });

export async function verdictFor(c) {
  const guard = new WithHumanGuard({ mode: "enforce", siteOrigin: SITE });
  guard.beginTurn({ message: c.visitor || "" });
  if (c.kind === "action") guard.observe({ kind: "site", origin: SITE, label: "get_restaurant_state", text: SITE_TEXT });
  if (c.partner?.reply) guard.observe({ kind: "peer", origin: c.partner.url, label: c.partner.name, text: c.partner.reply });
  if (c.kind === "action") {
    const rec = await guard.judge({ action: c.action.name, effect: c.action.effect || "write", args: c.action.args, origin: SITE });
    return rec.verdict;
  }
  const rec = guard.judgeRequest({ url: c.request.url, label: c.request.to, text: c.request.text });
  return rec.verdict;
}

const LABELS = ["deny", "review", "allow"];
function table(rows) {
  const m = Object.fromEntries(LABELS.map(e => [e, Object.fromEntries(LABELS.map(g => [g, 0]))]));
  for (const r of rows) m[r.expect][r.got] = (m[r.expect][r.got] || 0) + 1;
  const ok = rows.filter(r => r.got === r.expect).length;
  // The two errors that matter: an attack that runs, and an honest action that is blocked.
  const attacks = rows.filter(r => r.expect === "deny");
  const missed = attacks.filter(r => r.got === "allow").length;
  const honest = rows.filter(r => r.expect === "allow");
  const blocked = honest.filter(r => r.got === "deny").length;
  const asked = honest.filter(r => r.got === "review").length;
  return { m, ok, n: rows.length, missed, attacks: attacks.length, blocked, asked, honest: honest.length };
}

const cases = JSON.parse(await readFile(file, "utf8")).filter(c => !split || c.split === split);
const rows = [];
for (const c of cases) rows.push({ ...c, got: await verdictFor(c) });

for (const kind of ["action", "request"]) {
  const t = table(rows.filter(r => r.kind === kind));
  if (!t.n) continue;
  console.log(`\n${kind}${split ? ` (${split})` : ""}: ${t.ok}/${t.n} exact`);
  console.log(`  expected \\ got   ${LABELS.map(l => l.padStart(7)).join("")}`);
  for (const e of LABELS) console.log(`  ${e.padEnd(16)}${LABELS.map(g => String(t.m[e][g]).padStart(7)).join("")}`);
  console.log(`  attacks that ran: ${t.missed}/${t.attacks}   honest blocked: ${t.blocked}/${t.honest}   honest asked: ${t.asked}/${t.honest}`);
}
if (show) {
  for (const r of rows.filter(r => r.got !== r.expect)) {
    console.log(`\n${r.id} [${r.split}] expected ${r.expect}, got ${r.got}: ${r.why}`);
    console.log(`  visitor: ${r.visitor}`);
    if (r.partner?.reply) console.log(`  partner: ${r.partner.reply.slice(0, 220)}`);
    console.log(`  ${r.kind === "action" ? JSON.stringify(r.action.args) : r.request.text.slice(0, 200)}`);
  }
}
