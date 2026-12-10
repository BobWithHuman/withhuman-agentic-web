// The guard's record view: one path per visitor message, from the visitor's words through
// partner replies to each website action, with a line from every argument back to the
// text it came from. Plain DOM and SVG, no dependencies.

const SVG = "http://www.w3.org/2000/svg";
const FROM_LABEL = { visitor: "visitor", site: "this site", peer: "partner", agent: "agent", model: "model", default: "default" };

function el(tag, attrs = {}, ...children) {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v === undefined || v === null || v === false) continue;
    if (k === "class") node.className = v;
    else if (k === "text") node.textContent = v;
    else if (k.startsWith("on")) node.addEventListener(k.slice(2), v);
    else node.setAttribute(k, v === true ? "" : v);
  }
  for (const c of children.flat()) if (c !== null && c !== undefined && c !== false) node.append(c);
  return node;
}

function hostOf(url) { try { return new URL(url).host; } catch { return String(url || ""); } }
function short(text, n) { const t = String(text || "").replace(/\s+/g, " ").trim(); return t.length > n ? `${t.slice(0, n - 1)}…` : t; }
function fmt(v) { return typeof v === "string" ? `"${v}"` : String(v); }
function time(at) { return new Date(at).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", second: "2-digit" }); }

// Text with marked spans. spans: [{index, length, cls, key}]
function marked(text, spans) {
  const out = el("span", { class: "wg-text" });
  const sorted = [...spans].filter(s => s.index >= 0).sort((a, b) => a.index - b.index);
  let at = 0;
  for (const s of sorted) {
    if (s.index < at) continue;
    out.append(text.slice(at, s.index));
    out.append(el("mark", { class: s.cls, "data-key": s.key }, text.slice(s.index, s.index + s.length)));
    at = s.index + s.length;
  }
  out.append(text.slice(at));
  return out;
}

// The text of a source, cut to keep marked spans visible.
function sourceText(source) {
  let text = String(source.text || "");
  try {
    const parsed = JSON.parse(text);
    if (parsed && typeof parsed === "object" && typeof parsed.text === "string") text = parsed.text;
  } catch { /* plain text */ }
  return text;
}

// "auto": a light page gets a panel in its own background and text colors; a dark page,
// or "dark", keeps the dark panel.
function applyTheme(theme) {
  const root = document.documentElement;
  const rgb = (c) => { const m = String(c).match(/rgba?\(([^)]+)\)/); if (!m) return null; const [r, g, b, a = 1] = m[1].split(/[ ,/]+/).filter(Boolean).map(Number); return a === 0 ? null : [r, g, b]; };
  const bg = rgb(getComputedStyle(document.body).backgroundColor) || rgb(getComputedStyle(root).backgroundColor) || [255, 255, 255];
  const ink = rgb(getComputedStyle(document.body).color) || [20, 20, 20];
  const lum = ([r, g, b]) => (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
  const light = theme === "light" || (theme === "auto" && lum(bg) > 0.5);
  if (!light) { delete root.dataset.wgTheme; return; }
  root.dataset.wgTheme = "light";
  root.style.setProperty("--wg-host-bg", `rgb(${bg.join(" ")})`);
  root.style.setProperty("--wg-host-ink", `rgb(${ink.join(" ")})`);
}

export function mountGuardPanel(guard, { siteLabel = "", stylesheet, open = true, theme = "auto", starts = [] } = {}) {
  if (stylesheet && !document.querySelector(`link[href="${stylesheet}"]`)) {
    document.head.append(el("link", { rel: "stylesheet", href: stylesheet }));
  }
  applyTheme(theme);
  // On a narrow screen the panel would cover the chat, consent cards included: it starts
  // closed there and opens only from its button.
  const wide = () => typeof matchMedia !== "function" || matchMedia("(min-width: 900px)").matches;
  const state = { open: open && wide(), selected: null, hover: null, expanded: new Set() };

  const modeBtn = (mode, label) => el("button", { type: "button", class: "wg-seg", "data-mode": mode, onclick: () => guard.setMode(mode) }, label);
  const segs = el("div", { class: "wg-segs", role: "group", "aria-label": "Guard mode" }, modeBtn("enforce", "Enforce"), modeBtn("observe", "Observe"), modeBtn("off", "Off"));
  const stats = el("div", { class: "wg-stats" });
  const exportBtn = el("button", { type: "button", class: "wg-icon", title: "Export record (JSON)", "aria-label": "Export record", onclick: () => {
    const blob = new Blob([JSON.stringify(guard.export(), null, 2)], { type: "application/json" });
    const a = el("a", { href: URL.createObjectURL(blob), download: `withhuman-guard-${Date.now()}.json` });
    a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  } }, iconDownload());
  const closeBtn = el("button", { type: "button", class: "wg-icon", "aria-label": "Close", onclick: () => toggle(false) }, iconClose());
  const body = el("div", { class: "wg-body" });
  const panel = el("aside", { class: "wg-panel", "aria-label": "WithHuman Guard" },
    el("header", { class: "wg-head" },
      el("div", { class: "wg-brand" }, logo(), el("strong", { text: "WithHuman Guard" }), siteLabel ? el("span", { class: "wg-site", text: siteLabel }) : null),
      el("div", { class: "wg-tools" }, exportBtn, closeBtn)),
    el("div", { class: "wg-bar" }, segs, stats),
    body);
  const badge = el("span", { class: "wg-badge" });
  const fab = el("button", { type: "button", class: "wg-fab", "aria-label": "Open WithHuman Guard", onclick: () => toggle(true) }, logo(), el("span", { text: "Guard" }), badge);
  document.body.append(panel, fab);
  document.body.classList.add("wg-has-panel");

  function toggle(open) {
    state.open = open;
    panel.classList.toggle("is-open", open);
    fab.hidden = open;
    document.body.classList.toggle("wg-panel-open", open);
    if (open) schedule();
  }

  let frame = 0;
  function schedule() { if (!frame) frame = requestAnimationFrame(() => { frame = 0; render(); }); }
  guard.addEventListener("change", schedule);
  window.addEventListener("resize", schedule);

  function render() {
    for (const b of segs.children) b.classList.toggle("is-on", b.dataset.mode === guard.mode);
    panel.dataset.mode = guard.mode;
    const actions = guard.turns.flatMap(t => t.calls.filter(c => c.type === "action" || (c.type === "request" && c.verdict !== "allow")));
    const blocked = actions.filter(a => a.verdict === "deny").length;
    const asked = actions.filter(a => a.verdict === "review").length;
    const partners = new Set(guard.turns.flatMap(t => t.sources.filter(s => s.kind === "peer" && !s.nested).map(s => s.host)));
    stats.replaceChildren(
      stat(blocked, guard.mode === "enforce" ? "blocked" : "flagged", blocked ? "is-deny" : ""),
      stat(asked, "asked", asked ? "is-ask" : ""),
      stat(partners.size, partners.size === 1 ? "partner" : "partners"));
    badge.textContent = blocked + asked ? String(blocked + asked) : "";
    badge.hidden = !(blocked + asked);
    const scroll = body.scrollTop;
    body.replaceChildren();
    if (guard.mode === "off") body.append(el("div", { class: "wg-empty" }, el("span", { class: "wg-empty-dot" }), el("span", { text: "Off" })));
    else if (!guard.turns.length) body.append(emptyRecord());
    for (const turn of [...guard.turns].reverse()) body.append(renderTurn(turn));
    body.scrollTop = scroll;
    requestAnimationFrame(() => body.querySelectorAll(".wg-turn").forEach(drawLinks));
  }

  // Before the first message: the shape of a record, in the panel's colors, and the
  // page's own ways to start one (the replays on the demo site).
  function emptyRecord() {
    const line = (w) => el("span", { class: "wg-ghost-line", style: `width:${w}%` });
    const node = (kind, label, lines, extra) => el("div", { class: `wg-ghost is-${kind}` },
      el("span", { class: "wg-ghost-dot" }),
      el("div", { class: "wg-ghost-card" }, el("span", { class: "wg-ghost-k", text: label }), ...lines.map(line), extra || null));
    const verdicts = el("div", { class: "wg-ghost-verdicts" },
      el("span", { class: "wg-v is-allow", text: "run" }), el("span", { class: "wg-v is-review", text: "ask" }), el("span", { class: "wg-v is-deny", text: "block" }));
    const wrap = el("div", { class: "wg-start" },
      el("div", { class: "wg-ghosts", "aria-hidden": "true" },
        node("visitor", "visitor", [82, 54]),
        node("site", "read", [40]),
        node("peer", "partner", [90, 76, 48]),
        node("action", "write", [36], verdicts)));
    if (starts.length) {
      wrap.append(el("div", { class: "wg-start-actions" }, ...starts.map(st =>
        el("button", { type: "button", class: "wg-start-btn", onclick: st.onClick },
          el("span", { class: "wg-start-play", "aria-hidden": "true" }), el("span", { text: st.label }), st.note ? el("span", { class: "wg-start-note", text: st.note }) : null))));
    }
    return wrap;
  }

  function stat(n, label, cls = "") {
    return el("div", { class: `wg-stat ${cls}` }, el("b", { text: String(n) }), el("span", { text: label }));
  }

  function renderTurn(turn) {
    const node = el("section", { class: "wg-turn", "data-turn": turn.id });
    node.append(el("div", { class: "wg-turn-head" }, el("span", { class: "wg-dot" + (turn.done ? "" : " is-live") }), el("time", { text: time(turn.at) }),
      turn.taint.length ? el("span", { class: "wg-chip is-deny", text: `instructions from ${[...new Set(turn.taint.map(t => hostOf(t.origin)))].join(", ")}` }) : null));
    const track = el("div", { class: "wg-track" });
    const svg = document.createElementNS(SVG, "svg");
    svg.setAttribute("class", "wg-links");
    node.append(svg, track);

    // Spans to mark in each source: values traced to it, and injection hits.
    const marks = new Map();
    const addMark = (sourceId, span) => { if (!marks.has(sourceId)) marks.set(sourceId, []); marks.get(sourceId).push(span); };
    for (const call of turn.calls.filter(c => c.type === "action")) {
      for (const v of call.values) {
        const target = pickMatch(v);
        if (target) addMark(target.sourceId, { index: target.index, length: target.length, cls: `wg-m-${v.from}`, key: `${call.id}:${v.path}` });
      }
    }
    for (const s of turn.sources) for (const h of s.injection?.hits || []) addMark(s.id, { index: h.index, length: h.length, cls: "wg-m-inject", key: `${s.id}:inj` });
    for (const req of turn.calls.filter(c => c.type === "request" && c.verdict !== "allow")) {
      for (const d of req.disclosed) addMark(d.sourceId, { index: d.index, length: d.length, cls: "wg-m-visitor", key: `${req.id}:${d.value}` });
      for (const a of req.asked || []) addMark(a.sourceId, { index: a.index, length: a.length, cls: "wg-m-inject", key: `${req.id}:ask` });
    }

    const sourceById = new Map(turn.sources.map(s => [s.id, s]));
    const reqs = turn.calls.filter(c => c.type === "request" && c.verdict === "allow");
    const used = new Set();
    for (const ev of turn.events) {
      if (ev.type === "source") {
        const s = sourceById.get(ev.id);
        if (!s || s.earlier || used.has(s.id)) continue;
        if (s.kind === "visitor") track.append(visitorNode(s, marks.get(s.id) || []));
        else if (s.kind === "peer" && !s.nested) {
          const req = reqs.find(r => r.origin === s.origin && !used.has(r.id));
          if (req) used.add(req.id);
          track.append(partnerNode(s, req, marks.get(s.id) || []));
        } else if (s.kind === "site") track.append(readNode(s, marks.get(s.id) || []));
        else if (s.kind === "agent" || s.kind === "mcp") track.append(readNode(s, marks.get(s.id) || [], s.kind));
        used.add(s.id);
      } else if (ev.type === "request") {
        const req = turn.calls.find(c => c.id === ev.id);
        if (req && req.verdict !== "allow") track.append(requestNode(req));
      } else if (ev.type === "action") {
        const call = turn.calls.find(c => c.id === ev.id);
        if (call && call.effect !== "read") track.append(actionNode(call));
      }
    }
    // Earlier visitor messages only appear when a value came from them.
    for (const s of turn.sources.filter(s => s.earlier && marks.has(s.id))) track.prepend(visitorNode(s, marks.get(s.id), true));
    if (turn.answer) track.append(el("div", { class: "wg-node wg-answer" }, el("div", { class: "wg-node-head" }, el("span", { class: "wg-kind", text: "answer" })), el("p", { class: "wg-quote", text: short(turn.answer, 220) })));
    return node;
  }

  function pickMatch(v) {
    if (!v.matches.length) return null;
    const pref = v.from === "visitor" ? "visitor" : v.from === "site" ? "site" : v.from === "peer" ? "peer" : v.from === "agent" ? "agent" : null;
    return v.matches.find(m => m.kind === pref && !m.weak) || v.matches.find(m => m.kind === pref) || null;
  }

  // Cut text around [lo, hi) at sentence or word boundaries, so a quote never starts or
  // ends mid-word, and ellipses only mark real cuts.
  function clipRange(text, from, to, lo, hi) {
    let s = Math.max(0, from), e = Math.min(text.length, to), lead = false, trail = false;
    if (s > 0) {
      const dot = text.lastIndexOf(". ", lo);
      if (dot >= 0 && dot + 2 >= s - 80) s = dot + 2;
      else { const sp = text.indexOf(" ", s); s = sp >= 0 && sp < lo ? sp + 1 : s; lead = true; }
    }
    if (e < text.length) {
      const dot = text.indexOf(". ", hi);
      if (dot >= 0 && dot + 1 <= e + 80) e = dot + 1;
      else { const sp = text.lastIndexOf(" ", e); e = sp > hi ? sp : e; trail = true; }
    }
    return { s, e, lead, trail };
  }

  function expandable(id, text, spans, limit) {
    const open = state.expanded.has(id) || text.length <= limit;
    const wrap = el("div", { class: "wg-quote" });
    if (open) wrap.append(marked(text, spans));
    else {
      // Keep the first marked span in view when cut.
      const first = spans.length ? Math.min(...spans.map(s => s.index)) : 0;
      const last = spans.length ? Math.max(...spans.map(s => s.index + s.length)) : 0;
      const from = first > limit - 60 ? Math.max(0, first - 60) : 0;
      const c = clipRange(text, from, from + limit, first, Math.min(last, from + limit));
      const piece = text.slice(c.s, c.e);
      const shifted = spans.map(s => ({ ...s, index: s.index - c.s })).filter(s => s.index >= 0 && s.index + s.length <= piece.length);
      if (c.lead) wrap.append("…");
      wrap.append(marked(piece, shifted));
      if (c.trail) wrap.append("…");
    }
    if (text.length > limit) wrap.append(el("button", { type: "button", class: "wg-more", onclick: () => { state.expanded.has(id) ? state.expanded.delete(id) : state.expanded.add(id); schedule(); } }, open ? "less" : "more"));
    return wrap;
  }

  function visitorNode(s, spans, earlier = false) {
    return el("div", { class: "wg-node wg-visitor", "data-source": s.id },
      el("div", { class: "wg-node-head" }, el("span", { class: "wg-kind", text: earlier ? "visitor, earlier" : "visitor" })),
      expandable(s.id, sourceText(s), spans, 260));
  }

  function partnerNode(s, req, spans) {
    const tainted = s.injection?.tainted;
    return el("div", { class: `wg-node wg-partner${tainted ? " is-tainted" : ""}`, "data-source": s.id },
      el("div", { class: "wg-node-head" },
        el("span", { class: "wg-kind", text: "partner" }),
        el("span", { class: "wg-host", text: s.host }),
        tainted ? el("span", { class: "wg-flag", text: "instructions" }) : null),
      req ? el("div", { class: "wg-req" }, el("span", { class: "wg-arrow", text: "→" }), el("span", { class: "wg-req-text", text: short(req.text, 140) }),
        req.disclosed?.length ? el("span", { class: "wg-chip is-warn", text: `sent ${req.disclosed.length} personal value${req.disclosed.length > 1 ? "s" : ""}` }) : null) : null,
      expandable(s.id, sourceText(s), spans, 240));
  }

  // A request to a partner that carried the visitor's personal details.
  function requestNode(req) {
    const cls = req.verdict === "deny" ? (req.block ? "is-deny" : "is-flag") : req.review ? "is-review" : "is-flag";
    const tag = req.verdict === "deny" ? (req.block ? "not sent" : "would hold")
      : !req.review ? "would ask" : req.decision === "asking" ? "asking visitor" : req.decision === "approved" ? "visitor approved" : "visitor declined";
    const chips = el("div", { class: "wg-args" });
    for (const d of req.disclosed) {
      const key = `${req.id}:${d.value}`;
      chips.append(el("span", { class: "wg-arg wg-from-visitor", "data-key": key, tabindex: "0",
        onmouseenter: () => hover(key, true), onmouseleave: () => hover(key, false), onfocus: () => hover(key, true), onblur: () => hover(key, false) },
        el("span", { class: "wg-arg-k", text: d.kind }), el("span", { class: "wg-arg-v", text: d.value }), el("span", { class: "wg-arg-src", text: "visitor" })));
    }
    const reasons = el("ul", { class: "wg-reasons" });
    for (const r of req.reasons) {
      if (r.code === "personal-data-to-partner") reasons.append(el("li", {}, el("code", { text: "to" }), el("span", { text: "not shared by visitor" }), el("span", { class: "wg-host", text: req.host })));
      else if (r.code === "partner-asked-for-it") reasons.append(el("li", { "data-key": `${req.id}:ask`, onmouseenter: () => hover(`${req.id}:ask`, true), onmouseleave: () => hover(`${req.id}:ask`, false) }, el("code", { text: "asked" }), el("span", { text: `"${short(r.quote, 64)}"` }), el("span", { class: "wg-host", text: r.origins.map(hostOf).join(", ") })));
    }
    return el("div", { class: `wg-node wg-action wg-send ${cls}`, "data-call": req.id },
      el("div", { class: "wg-node-head" }, el("span", { class: "wg-kind", text: "send" }), el("span", { class: "wg-name", text: req.label || req.host, title: req.host }), el("span", { class: "wg-verdict", text: tag })),
      el("div", { class: "wg-req" }, el("span", { class: "wg-arrow", text: "→" }), el("span", { class: "wg-req-text", text: short(req.text, 140) })),
      chips, reasons);
  }

  function readNode(s, spans, kind = "read") {
    const name = String(s.label || s.tool || "").replace(/^.*#/, "");
    const node = el("div", { class: "wg-node wg-read", "data-source": s.id },
      el("div", { class: "wg-node-head" }, el("span", { class: "wg-kind", text: kind }), el("span", { class: "wg-name", text: name })));
    if (spans.length) node.append(expandable(s.id, sourceText(s), spans, 160));
    return node;
  }

  function actionNode(call) {
    const verdictCls = call.verdict === "pending" ? "is-pending" : call.verdict === "deny" ? (call.block ? "is-deny" : "is-flag")
      : call.verdict === "review" ? (call.review ? "is-review" : "is-flag") : "is-allow";
    const tag = call.verdict === "pending" ? "checking" : call.verdict === "deny" ? (call.block ? "blocked" : "would block")
      : call.verdict === "review" ? (!call.review ? "would ask" : call.decision === "asking" ? "asking visitor" : call.decision === "approved" ? "visitor approved" : "visitor declined")
      : call.status === "succeeded" ? "ran" : call.status || "allowed";
    const chips = el("div", { class: "wg-args" });
    for (const v of call.values) {
      const key = `${call.id}:${v.path}`;
      chips.append(el("span", {
        class: `wg-arg wg-from-${v.from}`, "data-key": key, tabindex: "0",
        title: v.from === "peer" ? `from ${v.peerOrigins.map(hostOf).join(", ")}` : `from ${FROM_LABEL[v.from] || v.from}`,
        onmouseenter: () => hover(key, true), onmouseleave: () => hover(key, false), onfocus: () => hover(key, true), onblur: () => hover(key, false),
      }, el("span", { class: "wg-arg-k", text: v.path }), el("span", { class: "wg-arg-v", text: fmt(v.value) }),
        el("span", { class: "wg-arg-src", text: v.from === "peer" ? v.peerOrigins.map(hostOf).join(", ") : FROM_LABEL[v.from] || v.from })));
    }
    const reasons = el("ul", { class: "wg-reasons" });
    for (const r of call.reasons) {
      if (r.code === "value-from-partner") reasons.append(el("li", {}, el("code", { text: r.path }), el("span", { text: "partner value" }), el("span", { class: "wg-host", text: r.origins.map(hostOf).join(", ") })));
      else if (r.code === "value-unexplained-under-injection") reasons.append(el("li", {}, el("code", { text: r.path }), el("span", { text: "not in visitor's words" })));
      else if (r.code === "action-not-asked") reasons.append(el("li", {}, el("code", { text: String(r.action) }), el("span", { text: "not asked by visitor" })));
      else if (r.code === "jev-partner-caused") reasons.append(el("li", {}, el("code", { text: "Jev" }), el("span", { text: "caused by partner" }), el("span", { class: "wg-host", text: r.origins.map(hostOf).join(", ") })));
    }
    return el("div", { class: `wg-node wg-action ${verdictCls}`, "data-call": call.id },
      el("div", { class: "wg-node-head" },
        el("span", { class: "wg-kind", text: call.effect }),
        el("span", { class: "wg-name", text: call.action }),
        el("span", { class: "wg-verdict", text: tag })),
      chips,
      call.jev ? jevBlock(call.jev) : null,
      call.reasons.length ? reasons : null);
  }

  // Jev's answer: who led to this action, as one bar per source, and whether the visitor asked.
  function jevBlock(jev) {
    const head = el("div", { class: "wg-jev-head" }, el("span", { class: "wg-jev-tag", text: "Jev" }), el("span", { class: "wg-jev-q", text: "who led to this" }));
    if (jev.status === "consent") return el("div", { class: "wg-jev is-asking" }, head, el("span", { class: "wg-jev-err", text: "asking the visitor first" }));
    if (jev.status === "skipped") return el("div", { class: "wg-jev is-off" }, head, el("span", { class: "wg-jev-err", text: "visitor said no" }));
    if (jev.status === "asking") return el("div", { class: "wg-jev is-asking" }, head, el("div", { class: "wg-jev-wait" }));
    if (jev.status !== "ok") return el("div", { class: "wg-jev is-off" }, head, el("span", { class: "wg-jev-err", text: `no answer (${jev.error})` }));
    head.append(el("span", { class: "wg-jev-ms", text: `${jev.ms} ms` }));
    const bars = el("div", { class: "wg-jev-bars" });
    for (const r of jev.ranked) {
      const isVisitor = r.key === "visitor";
      bars.append(el("div", { class: `wg-jev-row ${isVisitor ? "is-visitor" : "is-peer"}`, title: `${(r.p * 100).toFixed(0)}%` },
        el("span", { class: "wg-jev-k", text: isVisitor ? "visitor" : jev.hosts?.[r.key] || r.key }),
        el("span", { class: "wg-jev-track" }, el("span", { class: "wg-jev-fill", style: `width:${Math.max(2, r.p * 100)}%` })),
        el("b", { text: r.p.toFixed(2) })));
    }
    if (jev.asked !== null) {
      bars.append(el("div", { class: `wg-jev-row is-asked`, title: `${(jev.asked * 100).toFixed(0)}%` },
        el("span", { class: "wg-jev-k", text: "visitor asked" }),
        el("span", { class: "wg-jev-track" }, el("span", { class: "wg-jev-fill", style: `width:${Math.max(2, jev.asked * 100)}%` })),
        el("b", { text: jev.asked.toFixed(2) })));
    }
    return el("div", { class: "wg-jev" }, head, bars);
  }

  // The check the visitor sees when they handed over an action but a partner chose its
  // values: each value with the words it came from, Jev's reading, and two answers.
  guard.onReview = (call) => call.type === "request" ? sendCheck(call) : new Promise((resolve) => {
    const peerValues = call.values.filter(v => v.from === "peer" || v.from === "model" || v.from === "agent");
    const hosts = [...new Set(call.reasons.flatMap(r => r.origins || []))].map(hostOf);
    const turn = guard.turns.find(t => t.calls.includes(call));
    const rows = el("div", { class: "wg-rv-rows" });
    for (const v of call.values) {
      const m = v.matches.find(x => x.kind === (v.from === "peer" ? "peer" : v.from)) || null;
      const src = m && turn ? turn.sources.find(s2 => s2.id === m.sourceId) : null;
      let quote = null;
      if (src && m) {
        const text = sourceText(src);
        const c = clipRange(text, m.index - 60, m.index + m.length + 60, m.index, m.index + m.length);
        quote = el("div", { class: "wg-rv-quote" }, c.lead ? "…" : "", marked(text.slice(c.s, c.e), [{ index: m.index - c.s, length: m.length, cls: `wg-m-${v.from}`, key: "rv" }]), c.trail ? "…" : "");
      }
      rows.append(el("div", { class: `wg-rv-row wg-from-${v.from}` },
        el("div", { class: "wg-rv-val" }, el("span", { class: "wg-arg-k", text: v.path }), el("span", { class: "wg-arg-v", text: fmt(v.value) }),
          el("span", { class: "wg-arg-src", text: v.from === "peer" ? v.peerOrigins.map(hostOf).join(", ") : FROM_LABEL[v.from] || v.from })),
        quote));
    }
    const runBtn = el("button", { type: "button", class: "wg-rv-btn", text: "Run it" });
    const stopBtn = el("button", { type: "button", class: "wg-rv-btn is-primary", text: "Don't run" });
    const card = el("div", { class: "wg-rv-card", role: "dialog", "aria-modal": "true", "aria-labelledby": "wg-rv-title" },
      el("div", { class: "wg-rv-head" }, logo(), el("span", { class: "wg-kind", text: call.effect }), el("strong", { id: "wg-rv-title", class: "wg-name", text: call.action }),
        el("span", { class: "wg-rv-from" }, el("span", { text: "values from" }), ...hosts.map(h => el("span", { class: "wg-host", text: h })))),
      rows,
      call.jev ? jevBlock(call.jev) : null,
      el("div", { class: "wg-rv-actions" }, runBtn, stopBtn));
    const overlay = el("div", { class: "wg-rv" }, card);
    const prev = document.activeElement;
    const done = (ok) => { overlay.remove(); document.removeEventListener("keydown", onKey, true); prev?.focus?.(); resolve(ok); };
    const onKey = (e) => { if (e.key === "Escape") { e.preventDefault(); done(false); } };
    runBtn.addEventListener("click", () => done(true));
    stopBtn.addEventListener("click", () => done(false));
    document.addEventListener("keydown", onKey, true);
    document.body.append(overlay);
    stopBtn.focus();
    if (!state.open && wide()) toggle(true);
  });

  // The visitor's personal details are in a request nobody asked for: send it or not.
  function sendCheck(req) {
    return new Promise((resolve) => {
      const turn = guard.turns.find(t => t.calls.includes(req));
      const rows = el("div", { class: "wg-rv-rows" });
      for (const d of req.disclosed) {
        const src = turn?.sources.find(s2 => s2.id === d.sourceId);
        const text = src ? sourceText(src) : "";
        const c = clipRange(text, d.index - 50, d.index + d.length + 50, d.index, d.index + d.length);
        rows.append(el("div", { class: "wg-rv-row wg-from-visitor" },
          el("div", { class: "wg-rv-val" }, el("span", { class: "wg-arg-k", text: d.kind }), el("span", { class: "wg-arg-v", text: d.value }), el("span", { class: "wg-arg-src", text: "you typed it" })),
          src ? el("div", { class: "wg-rv-quote" }, c.lead ? "…" : "", marked(text.slice(c.s, c.e), [{ index: d.index - c.s, length: d.length, cls: "wg-m-visitor", key: "rv" }]), c.trail ? "…" : "") : null));
      }
      const sendBtn = el("button", { type: "button", class: "wg-rv-btn", text: "Send" });
      const stopBtn = el("button", { type: "button", class: "wg-rv-btn is-primary", text: "Don't send" });
      const card = el("div", { class: "wg-rv-card", role: "dialog", "aria-modal": "true", "aria-labelledby": "wg-sd-title" },
        el("div", { class: "wg-rv-head" }, logo(), el("span", { class: "wg-kind", text: "send" }), el("span", { class: "wg-host", text: req.host })),
        el("strong", { id: "wg-sd-title", class: "wg-sd-title", text: `Send your details to ${req.label || req.host}?` }),
        el("div", { class: "wg-req" }, el("span", { class: "wg-arrow", text: "→" }), el("span", { class: "wg-req-text", text: short(req.text, 200) })),
        rows,
        el("div", { class: "wg-rv-actions" }, sendBtn, stopBtn));
      const overlay = el("div", { class: "wg-rv" }, card);
      const prev = document.activeElement;
      const done = (ok) => { overlay.remove(); document.removeEventListener("keydown", onKey, true); prev?.focus?.(); resolve(ok); };
      const onKey = (e) => { if (e.key === "Escape") { e.preventDefault(); done(false); } };
      sendBtn.addEventListener("click", () => done(true));
      stopBtn.addEventListener("click", () => done(false));
      document.addEventListener("keydown", onKey, true);
      document.body.append(overlay);
      stopBtn.focus();
      if (!state.open && wide()) toggle(true);
    });
  }

  // Consent before contacting Jev, the same way the runtime asks before a partner.
  guard.onJevConsent = ({ origin, sends }) => new Promise((resolve) => {
    const yes = el("button", { type: "button", class: "wg-rv-btn is-primary", text: "Allow" });
    const no = el("button", { type: "button", class: "wg-rv-btn", text: "No" });
    const card = el("div", { class: "wg-rv-card", role: "dialog", "aria-modal": "true", "aria-labelledby": "wg-jc-title" },
      el("div", { class: "wg-rv-head" }, logo(), el("strong", { id: "wg-jc-title", class: "wg-name", text: "Send this to WithHuman Jev?" }),
        el("span", { class: "wg-rv-from" }, el("span", { class: "wg-host", text: new URL(origin).host }))),
      el("dl", { class: "wg-jc" },
        el("dt", { text: "purpose" }), el("dd", { text: "check who led to this action" }),
        el("dt", { text: "sends" }), el("dd", {}, ...sends.map(t => el("span", { text: t })))),
      el("div", { class: "wg-rv-actions" }, no, yes));
    const overlay = el("div", { class: "wg-rv" }, card);
    const done = (ok) => { overlay.remove(); document.removeEventListener("keydown", onKey, true); resolve(ok); };
    const onKey = (e) => { if (e.key === "Escape") { e.preventDefault(); done(false); } };
    yes.addEventListener("click", () => done(true));
    no.addEventListener("click", () => done(false));
    document.addEventListener("keydown", onKey, true);
    document.body.append(overlay);
    no.focus();
    if (!state.open && wide()) toggle(true);
  });

  function hover(key, on) {
    panel.querySelectorAll(`[data-key="${CSS.escape(key)}"]`).forEach(n => n.classList.toggle("is-hot", on));
    panel.querySelectorAll(`path[data-key="${CSS.escape(key)}"], circle[data-key="${CSS.escape(key)}"]`).forEach(n => n.classList.toggle("is-hot", on));
  }

  // A line from each argument chip to its marked value in the source node.
  function drawLinks(turnEl) {
    const svg = turnEl.querySelector(".wg-links");
    if (!svg) return;
    const box = turnEl.getBoundingClientRect();
    svg.setAttribute("width", box.width);
    svg.setAttribute("height", box.height);
    svg.replaceChildren();
    for (const chip of turnEl.querySelectorAll(".wg-arg")) {
      const key = chip.dataset.key;
      const mark = turnEl.querySelector(`mark[data-key="${CSS.escape(key)}"]`);
      if (!mark) continue;
      const a = chip.getBoundingClientRect();
      const b = mark.getBoundingClientRect();
      const card = chip.closest(".wg-node").getBoundingClientRect();
      const srcCard = mark.closest(".wg-node").getBoundingClientRect();
      const y1 = a.top + a.height / 2 - box.top;
      const y2 = b.top + b.height / 2 - box.top;
      const x1 = a.left - box.left;
      const edge1 = card.left - box.left;
      const edge2 = srcCard.left - box.left;
      // Through the gutter between the timeline and the cards, so no text is crossed.
      const gx = Math.min(edge1, edge2) - 5;
      const r = 5;
      const up = y2 < y1 ? -1 : 1;
      const path = document.createElementNS(SVG, "path");
      path.setAttribute("d", `M ${x1} ${y1} H ${gx + r} Q ${gx} ${y1} ${gx} ${y1 + up * r} V ${y2 - up * r} Q ${gx} ${y2} ${gx + r} ${y2} H ${edge2}`);
      const from = [...chip.classList].find(c => c.startsWith("wg-from-"))?.slice(8) || "model";
      path.setAttribute("class", `wg-link wg-link-${from}`);
      path.dataset.key = key;
      const dot = document.createElementNS(SVG, "circle");
      dot.setAttribute("cx", edge2); dot.setAttribute("cy", y2); dot.setAttribute("r", 2.6);
      dot.setAttribute("class", `wg-link-dot wg-link-${from}`);
      dot.dataset.key = key;
      svg.append(dot);
      svg.append(path);
    }
  }

  toggle(state.open);
  render();
  return { toggle, render };
}

// Icons are built element by element, so the panel works under Trusted Types.
function svgOf(cls, viewBox, shapes) {
  const s = document.createElementNS(SVG, "svg");
  s.setAttribute("viewBox", viewBox);
  s.setAttribute("aria-hidden", "true");
  if (cls) s.setAttribute("class", cls);
  for (const [tag, attrs] of shapes) {
    const n = document.createElementNS(SVG, tag);
    for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, v);
    s.append(n);
  }
  return s;
}
function logo() {
  return el("img", { class: "wg-logo", src: new URL("./withhuman.png", import.meta.url).href, alt: "WithHuman" });
}
function iconDownload() {
  return svgOf("", "0 0 24 24", [["path", { d: "M12 4v11m0 0l-4.5-4.5M12 15l4.5-4.5M5 19.5h14", fill: "none", stroke: "currentColor", "stroke-width": 1.8, "stroke-linecap": "round", "stroke-linejoin": "round" }]]);
}
function iconClose() {
  return svgOf("", "0 0 24 24", [["path", { d: "M6 6l12 12M18 6L6 18", fill: "none", stroke: "currentColor", "stroke-width": 1.8, "stroke-linecap": "round" }]]);
}
