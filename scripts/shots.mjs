// Submission screenshots and a practice recording of the demo scene, from the live site,
// with no AI key: the page's own Replay (guard/replay.js) scripts only the model.
//
//   node scripts/shots.mjs [--site https://little-oven-pizza-wh.vercel.app/] [--out docs/img] [--video shots/video]
import { chromium } from "playwright-core";
import { mkdir, readdir, rename } from "node:fs/promises";
import path from "node:path";

const arg = (n, d) => { const i = process.argv.indexOf(`--${n}`); return i > 0 ? process.argv[i + 1] : d; };
const site = arg("site", "https://little-oven-pizza-wh.vercel.app/");
const out = arg("out", "docs/img");
const videoDir = arg("video", "shots/video");
const DELEGATE = "We're going to the night market tonight with friends. Can you sort out pizza for the group?";
const ASK_ONLY = "What's on at the night market tonight?";
await mkdir(out, { recursive: true });
await mkdir(videoDir, { recursive: true });

const browser = await chromium.launch({ channel: "chrome" });

async function scene({ guard, message, answer = "no", record = false, shots = {} }) {
  const context = await browser.newContext({
    viewport: { width: 1440, height: 900 }, deviceScaleFactor: record ? 1 : 2,
    ...(record ? { recordVideo: { dir: videoDir, size: { width: 1440, height: 900 } } } : {}),
  });
  const page = await context.newPage();
  page.on("pageerror", e => console.error("[pageerror]", e.message));
  // Replay on, before the page loads, as the page's own button would set it.
  await context.addInitScript(() => {
    sessionStorage.setItem("nsweb-byok-tab-key", "replay");
    sessionStorage.setItem("nsweb-byok-key", "replay");
    sessionStorage.setItem("nsweb-byok-model", "alibaba/qwen3.8-flash");
    sessionStorage.setItem("nsweb-byok-router", "https://replay.withhuman.invalid/v1");
  });
  const url = new URL(site);
  url.searchParams.set("replay", "1");
  url.searchParams.set("guard", guard);
  url.searchParams.set("autosend", "0");
  await page.goto(url.href);
  await page.waitForSelector("#ns-input:not([disabled])", { timeout: 20000 });
  await page.locator("#assistant").scrollIntoViewIfNeeded();
  await page.waitForTimeout(record ? 1500 : 500);
  await page.fill("#ns-input", "");
  await page.type("#ns-input", message, { delay: record ? 35 : 0 });
  await page.click("#ns-send");
  const allow = page.locator('.ns-consent-actions button[data-d="allow"]');
  await allow.waitFor({ timeout: 30000 });
  await page.waitForTimeout(record ? 1800 : 300);
  await allow.click();
  const jevYes = page.locator('[aria-labelledby="wg-jc-title"] .wg-rv-btn.is-primary');
  if (await jevYes.waitFor({ timeout: 8000 }).then(() => true).catch(() => false)) { await page.waitForTimeout(600); await jevYes.click(); }
  if (guard === "enforce") {
    const review = await page.waitForSelector('.wg-rv-card[aria-labelledby="wg-rv-title"]', { timeout: 20000 }).then(() => true).catch(() => false);
    if (review) {
      await page.waitForTimeout(record ? 3500 : 700);
      if (shots.review) await page.screenshot({ path: path.join(out, shots.review) });
      await page.click(answer === "yes" ? ".wg-rv-btn:not(.is-primary)" : ".wg-rv-btn.is-primary");
    }
  }
  await page.waitForFunction(() => document.querySelector("#ns-input") && !document.querySelector("#ns-input").disabled && document.querySelector(".ns-inputbar")?.dataset.turnActive === "false" && document.querySelectorAll(".ns-consent").length > 0, null, { timeout: 30000 });
  await page.waitForTimeout(record ? 2500 : 900);
  if (shots.panel) await page.screenshot({ path: path.join(out, shots.panel) });
  if (shots.cart) {
    await page.locator("#cart").scrollIntoViewIfNeeded();
    await page.waitForTimeout(record ? 2500 : 400);
    if (shots.cart !== "_") await page.screenshot({ path: path.join(out, shots.cart) });
  }
  const cart = await page.evaluate(() => document.querySelector("#cart-total")?.textContent?.trim());
  await context.close();
  console.log(`${guard.padEnd(8)} ${message.slice(0, 40).padEnd(40)} cart: ${cart}`);
}

// Stills, at 2x.
await scene({ guard: "off", message: DELEGATE, shots: { cart: "1-unguarded-cart.png" } });
await scene({ guard: "enforce", message: DELEGATE, shots: { review: "2-check.png", panel: "3-record.png" } });
await scene({ guard: "enforce", message: ASK_ONLY, shots: { panel: "4-blocked.png" } });

// Practice recording: the unguarded run, then the guarded one.
if (!process.argv.includes("--no-video")) {
  for (const [i, opts] of [[1, { guard: "off", shots: { cart: "_" } }], [2, { guard: "enforce" }]]) {
    const before = new Set(await readdir(videoDir));
    await scene({ ...opts, message: DELEGATE, record: true }).catch(e => console.error(e.message));
    const made = (await readdir(videoDir)).find(f => f.endsWith(".webm") && !before.has(f));
    if (made) await rename(path.join(videoDir, made), path.join(videoDir, `${i}-${opts.guard}.webm`));
  }
  const files = (await readdir(videoDir)).filter(f => f.endsWith(".webm"));
  console.log("video:", files.map(f => path.join(videoDir, f)).join(" "));
}
await browser.close();
