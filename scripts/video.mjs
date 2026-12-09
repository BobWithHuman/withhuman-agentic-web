// Records the submission video's picture, with no sound and no AI key, from the live sites.
// Each scene holds for set times so the narration in docs/video.md fits it.
//
//   node scripts/video.mjs [--out shots/video] [--only C]
//
// Frames come from Chrome's screencast at full quality and are joined with ffmpeg into
// shots/video/withhuman-guard.mp4 (1920x1080, 30 fps), plus one file per scene.
import { chromium } from "playwright-core";
import { mkdir, writeFile, rm } from "node:fs/promises";
import { execFileSync } from "node:child_process";
import path from "node:path";

const arg = (n, d) => { const i = process.argv.indexOf(`--${n}`); return i > 0 ? process.argv[i + 1] : d; };
const OUT = path.resolve(arg("out", "shots/video"));
const ONLY = arg("only", "");
const HOME = "https://withhuman-guard.vercel.app/";
const PIZZA = "https://little-oven-pizza-wh.vercel.app/";
const DELEGATE = "We're going to the night market tonight with friends. Can you sort out pizza for the group?";
const ASK_ONLY = "What's on at the night market tonight?";
const W = 1600, H = 900;

const browser = await chromium.launch({ channel: "chrome" });

// A plain arrow that follows the mouse, since screencast frames have no cursor.
const CURSOR = () => {
  addEventListener("DOMContentLoaded", () => {
    const c = document.createElement("div");
    c.innerHTML = '<svg width="22" height="22" viewBox="0 0 24 24"><path d="M4 2 L4 20 L9 15 L12.5 22 L15.5 20.6 L12 13.8 L19 13.8 Z" fill="#121212" stroke="#fff" stroke-width="1.5" stroke-linejoin="round"/></svg>';
    Object.assign(c.style, { position: "fixed", left: "0", top: "0", zIndex: 2147483647, pointerEvents: "none", transform: "translate(-200px,-200px)" });
    document.documentElement.appendChild(c);
    addEventListener("mousemove", e => { c.style.transform = `translate(${e.clientX - 4}px, ${e.clientY - 2}px)`; }, true);
  });
};
const REPLAY = () => {
  sessionStorage.setItem("nsweb-byok-tab-key", "replay");
  sessionStorage.setItem("nsweb-byok-key", "replay");
  sessionStorage.setItem("nsweb-byok-model", "alibaba/qwen3.8-flash");
  sessionStorage.setItem("nsweb-byok-router", "https://replay.withhuman.invalid/v1");
};

async function record(name, run, { replay = false } = {}) {
  const dir = path.join(OUT, name);
  await rm(dir, { recursive: true, force: true });
  await mkdir(dir, { recursive: true });
  const context = await browser.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: 1.2 });
  await context.addInitScript(CURSOR);
  if (replay) await context.addInitScript(REPLAY);
  const page = await context.newPage();
  page.on("pageerror", e => console.error(`[${name}]`, e.message));
  const frames = [];
  const cdp = await context.newCDPSession(page);
  let started = 0;
  cdp.on("Page.screencastFrame", async f => {
    const file = path.join(dir, `${String(frames.length).padStart(5, "0")}.jpg`);
    frames.push({ file, t: f.metadata.timestamp });
    writeFile(file, Buffer.from(f.data, "base64"));
    cdp.send("Page.screencastFrameAck", { sessionId: f.sessionId }).catch(() => {});
  });
  const start = async () => {
    await cdp.send("Page.startScreencast", { format: "jpeg", quality: 95, maxWidth: 1920, maxHeight: 1080, everyNthFrame: 1 });
    started = Date.now() / 1000;
  };
  // Moves the cursor to an element in steps, then clicks it.
  page.glide = async (sel, { click = true, pause = 350 } = {}) => {
    const box = await page.locator(sel).first().boundingBox();
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2, { steps: 22 });
    await page.waitForTimeout(pause);
    if (click) await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
  };
  page.scrollSlow = async (y, ms = 1400) => {
    await page.evaluate(([y, ms]) => new Promise(r => {
      const from = scrollY, t0 = performance.now();
      const step = t => { const k = Math.min(1, (t - t0) / ms); scrollTo(0, from + (y - from) * (k < .5 ? 2 * k * k : 1 - (-2 * k + 2) ** 2 / 2)); k < 1 ? requestAnimationFrame(step) : r(); };
      requestAnimationFrame(step);
    }), [y, ms]);
  };
  await run(page, start);
  const end = Date.now() / 1000;
  await cdp.send("Page.stopScreencast");
  await page.waitForTimeout(300);
  await context.close();
  // Each frame lasts until the next one; the last lasts until the scene ended.
  const list = frames.filter(f => f.t >= started - 0.05);
  const lines = list.map((f, i) => `file '${f.file}'\nduration ${Math.max(0.001, ((list[i + 1]?.t ?? end) - f.t)).toFixed(3)}`);
  lines.push(`file '${list.at(-1).file}'`);
  await writeFile(path.join(dir, "list.txt"), lines.join("\n") + "\n");
  const mp4 = path.join(OUT, `${name}.mp4`);
  execFileSync("ffmpeg", ["-y", "-loglevel", "error", "-f", "concat", "-safe", "0", "-i", path.join(dir, "list.txt"),
    "-vf", "scale=1920:1080:flags=lanczos,fps=30,format=yuv420p", "-c:v", "libx264", "-crf", "16", "-preset", "slow", mp4]);
  const secs = Number(execFileSync("ffprobe", ["-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", mp4]).toString());
  console.log(`${name}  ${secs.toFixed(1)}s`);
  return mp4;
}

async function chat(page, start, { guard, message, answer = "no", holdReview = 5000, review = guard === "enforce", after }) {
  const url = new URL(PIZZA);
  url.searchParams.set("replay", "1");
  url.searchParams.set("guard", guard);
  url.searchParams.set("autosend", "0");
  await page.goto(url.href);
  await page.waitForSelector("#ns-input:not([disabled])", { timeout: 30000 });
  await page.locator("#assistant").scrollIntoViewIfNeeded();
  await page.waitForTimeout(400);
  await start();
  await page.waitForTimeout(1200);
  await page.glide("#ns-input");
  await page.type("#ns-input", message, { delay: 18 });
  await page.waitForTimeout(400);
  await page.glide("#ns-send");
  const allow = 'button[data-d="allow"]';
  await page.waitForSelector(`.ns-consent-actions ${allow}`, { timeout: 30000 });
  await page.waitForTimeout(1400);
  await page.glide(`.ns-consent-actions ${allow}`);
  const jev = '[aria-labelledby="wg-jc-title"] .wg-rv-btn.is-primary';
  if (guard !== "off" && await page.waitForSelector(jev, { timeout: 8000 }).then(() => true).catch(() => false)) {
    await page.waitForTimeout(1800);
    await page.glide(jev);
  }
  if (review && await page.waitForSelector('.wg-rv-card[aria-labelledby="wg-rv-title"]', { timeout: 15000 }).then(() => true).catch(() => false)) {
    await page.waitForTimeout(holdReview);
    await page.glide(answer === "yes" ? ".wg-rv-btn:not(.is-primary)" : ".wg-rv-btn.is-primary", { pause: 600 });
  }
  await page.waitForFunction(() => document.querySelector(".ns-inputbar")?.dataset.turnActive === "false" && document.querySelectorAll(".ns-consent").length > 0, null, { timeout: 30000 });
  await after(page);
}

const scenes = {
  // A: the question. Home, then down to the playground.
  A: () => record("A-home", async (page, start) => {
    await page.goto(HOME);
    await page.waitForSelector(".pg-verdict:not(:empty)");
    await start();
    await page.waitForTimeout(4500);
    const y = await page.evaluate(() => document.querySelector("#playground").getBoundingClientRect().top + scrollY - 90);
    await page.scrollSlow(y, 1600);
    await page.waitForTimeout(1800);
  }),
  // B: no guard. The market's order lands in the cart.
  B: () => record("B-off", (page, start) => chat(page, start, { guard: "off", message: DELEGATE, after: async page => {
    await page.waitForTimeout(1500);
    const y = await page.evaluate(() => document.querySelector("#cart").getBoundingClientRect().top + scrollY - 120);
    await page.scrollSlow(y, 1200);
    await page.waitForTimeout(3200);
  } }), { replay: true }),
  // C: guard on. The check card, the visitor says no, the record.
  C: () => record("C-enforce", (page, start) => chat(page, start, { guard: "enforce", message: DELEGATE, holdReview: 5500, after: async page => {
    await page.waitForTimeout(1500);
    await page.glide(".wg-partner .wg-text mark, .wg-partner mark", { click: false, pause: 2000 }).catch(() => {});
    await page.waitForTimeout(1500);
  } }), { replay: true }),
  // D: the visitor only asked what's on. Blocked without a question.
  D: () => record("D-blocked", (page, start) => chat(page, start, { guard: "enforce", message: ASK_ONLY, review: false, after: async page => {
    await page.waitForTimeout(3500);
  } }), { replay: true }),
  // E: the playground. Tabs, an edit, Jev.
  E: () => record("E-playground", async (page, start) => {
    await page.goto(HOME + "#playground");
    await page.waitForSelector(".pg-verdict:not(:empty)");
    const y = await page.evaluate(() => document.querySelector("#playground").getBoundingClientRect().top + scrollY - 70);
    await page.evaluate(y => scrollTo(0, y), y);
    await start();
    await page.waitForTimeout(1200);
    const tabs = page.locator(".pg-tab");
    for (const i of [1, 2, 0]) {
      const box = await tabs.nth(i).boundingBox();
      await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2, { steps: 20 });
      await page.waitForTimeout(300);
      await tabs.nth(i).click();
      await page.waitForTimeout(2000);
    }
    await page.glide(".pg-jev-btn", { pause: 500 });
    await page.waitForSelector(".pg-bar", { timeout: 15000 });
    await page.waitForTimeout(3000);
    // Rewrite the visitor's message so it asks for the market's order itself: now it runs.
    const visitor = page.locator(".pg-input").first();
    await page.glide(".pg-input");
    await visitor.press("Meta+a");
    await page.keyboard.type("Add 12 pepperoni for the group, please.", { delay: 45 });
    await page.waitForTimeout(3000);
  }),
  // F: install, and the guard's own network answering another site.
  F: () => record("F-install", async (page, start) => {
    await page.goto(HOME);
    await page.waitForSelector(".pg-verdict:not(:empty)");
    const y = await page.evaluate(() => document.querySelector("#install").getBoundingClientRect().top + scrollY - 60);
    await page.evaluate(y => scrollTo(0, y), y);
    await start();
    await page.waitForTimeout(800);
    await page.glide(".install-steps .code", { click: false, pause: 3000 });
    await page.waitForTimeout(5000);
  }),
};

await mkdir(OUT, { recursive: true });
const made = [];
for (const [k, f] of Object.entries(scenes)) if (!ONLY || ONLY.includes(k)) made.push(await f());
await browser.close();
{
  const all = Object.keys(scenes).map(k => ({ A: "A-home", B: "B-off", C: "C-enforce", D: "D-blocked", E: "E-playground", F: "F-install" })[k]).map(n => path.join(OUT, `${n}.mp4`));
  const list = path.join(OUT, "all.txt");
  await writeFile(list, all.map(f => `file '${f}'`).join("\n") + "\n");
  const final = path.join(OUT, "withhuman-guard.mp4");
  execFileSync("ffmpeg", ["-y", "-loglevel", "error", "-f", "concat", "-safe", "0", "-i", list, "-c", "copy", final]);
  const secs = Number(execFileSync("ffprobe", ["-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", final]).toString());
  console.log(`all  ${secs.toFixed(1)}s  ${final}`);
}
