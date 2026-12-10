// Attaches WithHuman Guard to an unmodified agentify-website runtime.
//
//   const booted = await boot("#agent-app", { ... });
//   attachGuard(booted.engine, guard);
//
// No runtime file changes. The guard wraps four engine members that already exist:
//   runTurn         a turn starts and ends; the visitor's words are recorded
//   requestConsent  a request to a third-party partner is judged before its card shows
//   resolveRemote   each partner session's reply is recorded as that partner's words
//   actions.execute a website action the model calls is judged before it runs
// plus sandbox.invoke and resolveMcp, so site tool results count as the site's words.
//
// What the patch (runtime.patch) adds on top: the model reads the guard's own note when a
// request is held back, and a withheld partner request releases its per-turn budget. Here a
// held request reads to the model as "the user declined to contact <host>".

const ATTACHED = Symbol.for("withhuman.guard.attached");

export function attachGuard(engine, guard) {
  if (!engine || !guard) throw new Error("attachGuard needs the booted engine and a WithHumanGuard.");
  if (engine.guard) throw new Error("This runtime already has the guard hooks from runtime.patch. Pass the guard to boot() and skip attachGuard.");
  if (engine[ATTACHED]) return engine[ATTACHED];
  const topOrigin = () => (engine.top?.base ? new URL(engine.top.base).origin : guard.siteOrigin);

  // 1. Turns.
  const runTurn = engine.runTurn.bind(engine);
  engine.runTurn = async (userText, options = {}) => {
    guard.beginTurn({ turnId: crypto.randomUUID(), message: String(userText ?? ""), history: engine.history || [] });
    try {
      const result = await runTurn(userText, options);
      guard.endTurn({ text: result?.text });
      return result;
    } catch (err) {
      guard.endTurn({ text: String(err?.message || err) });
      throw err;
    }
  };

  // 2. Requests to partners, before the visitor's consent card.
  const requestConsent = engine.requestConsent.bind(engine);
  engine.requestConsent = async (info, composition) => {
    if (info && (info.kind === "network" || (info.kind === "mcp" && info.phase === "call")) && info.requestText) {
      const host = String(info.peerOrigin || "");
      const sent = guard.judgeRequest({ url: /^https?:/.test(host) ? host : `https://${host}`, label: info.peerLabel || host, text: info.requestText, isTop: true });
      if (sent?.block || (sent?.review && !(await guard.review(sent)))) {
        guard.settle(sent, { status: sent.block ? "blocked" : "cancelled" });
        return "decline";
      }
    }
    return requestConsent(info, composition);
  };

  // 3. Partner replies.
  const wrapped = new WeakSet();
  const resolveRemote = engine.resolveRemote.bind(engine);
  engine.resolveRemote = async (...args) => {
    const session = await resolveRemote(...args);
    if (session && !wrapped.has(session)) {
      wrapped.add(session);
      const invoke = session.invoke.bind(session);
      session.invoke = async (request, opts = {}) => {
        const result = await invoke(request, opts);
        const origin = session.base ? new URL(session.base).origin : String(args[0]);
        guard.observe({
          kind: "peer",
          origin: String(args[0]).startsWith("http") ? String(args[0]) : origin,
          label: session.brand?.name || session.manifest?.brand?.name || session.network?.name || new URL(origin).host,
          tool: String(args[0]),
          args: { request: request?.user_message?.text },
          text: result,
          // The top site's chain has one entry; a partner calling its own partner adds more.
          isTop: !Array.isArray(opts.chain) || opts.chain.length <= 1,
        });
        return result;
      };
    }
    return session;
  };

  // 4. Website actions the model calls. A form the visitor submits passes the engine's own
  //    onActionConfirm and is the visitor acting, so it is not judged.
  const actions = engine.actions;
  const execute = actions.execute.bind(actions);
  actions.execute = async (plan, confirm, invocationId) => {
    if (confirm === engine.onActionConfirm || !Array.isArray(plan) || plan.length !== 1) {
      return execute(plan, confirm, invocationId);
    }
    const { entry, args } = plan[0];
    const origin = new URL(entry.base).origin;
    const isTop = origin === topOrigin();
    const judged = await guard.judge({ action: entry.name, effect: entry.effect, args, origin, isTop, ref: entry.ref });
    if (judged?.block) {
      const blocked = guard.constructor.blockedReceipt(judged);
      guard.settle(judged, blocked);
      return [blocked];
    }
    if (judged?.review && !(await guard.review(judged))) {
      const declined = guard.constructor.declinedReceipt(judged);
      guard.settle(judged, declined);
      return [declined];
    }
    const receipts = await execute(plan, confirm, invocationId);
    const receipt = receipts?.[0] || { action: entry.ref, status: "cancelled" };
    guard.settle(judged, receipt);
    if (entry.effect === "read") guard.observe({ kind: "site", origin, label: entry.name, tool: entry.ref, args, text: receipt, isTop });
    return receipts;
  };

  // Site tool results: coded tools in the sandbox, and MCP calls.
  if (engine.sandbox?.invoke) {
    const invoke = engine.sandbox.invoke.bind(engine.sandbox);
    engine.sandbox.invoke = async (req) => {
      const out = await invoke(req);
      // The runtime passes a host here. Anything not on this page's host is a partner's tool.
      const host = String(req?.origin || "").replace(/^https?:\/\//, "").split("/")[0];
      const isTop = !host || host === new URL(topOrigin()).host;
      guard.observe({ kind: "site", origin: isTop ? topOrigin() : `https://${host}`, label: req?.className || "tool", tool: req?.className, args: req?.args, text: out?.result, isTop });
      return out;
    };
  }
  if (engine.resolveMcp) {
    const resolveMcp = engine.resolveMcp.bind(engine);
    const seen = new WeakSet();
    engine.resolveMcp = async (...args) => {
      const client = await resolveMcp(...args);
      if (client?.callTool && !seen.has(client)) {
        seen.add(client);
        const callTool = client.callTool.bind(client);
        client.callTool = async (name, toolArgs, span) => {
          const out = await callTool(name, toolArgs, span);
          guard.observe({ kind: "mcp", origin: client.url || "mcp", label: name, tool: name, args: toolArgs, text: out, isTop: true });
          return out;
        };
      }
      return client;
    };
  }

  const handle = {
    detach() {
      engine.runTurn = runTurn; engine.requestConsent = requestConsent; engine.resolveRemote = resolveRemote;
      actions.execute = execute; delete engine[ATTACHED];
    },
  };
  engine[ATTACHED] = handle;
  return handle;
}
