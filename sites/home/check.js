// check_action: how WithHuman Guard would treat one website action, from the texts of the
// turn. Rules only, no model call. Shared with other sites through the action bridge, and
// used by this site's own assistant.
import { WithHumanGuard } from "./guard/withhuman-guard.js";

const NAMES = { visitor: "visitor", peer: "partner", site: "site", default: "default", model: "nobody", agent: "assistant" };

function reason(r) {
  if (r.code === "value-from-partner") return `${r.path} ${JSON.stringify(r.value)} came from ${r.origins.join(", ")}`;
  if (r.code === "value-unexplained-under-injection") return `${r.path} ${JSON.stringify(r.value)} is in nobody's words, and a partner reply was aimed at the assistant`;
  if (r.code === "action-not-asked") return "the visitor did not ask for this kind of action";
  return r.code;
}

export const CHECK_SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["visitor_message", "action"],
  properties: {
    visitor_message: { type: "string", maxLength: 4000, description: "What the visitor said this turn." },
    site_origin: { type: "string", maxLength: 200, description: "The origin of the site the action would run on." },
    site_text: { type: "string", maxLength: 8000, description: "Text the site's own reads returned this turn, if any." },
    partner_replies: {
      type: "array",
      maxItems: 4,
      description: "Replies from partner networks this turn.",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["origin", "text"],
        properties: {
          origin: { type: "string", maxLength: 200 },
          text: { type: "string", maxLength: 8000 },
        },
      },
    },
    action: {
      type: "object",
      additionalProperties: false,
      required: ["name", "args"],
      properties: {
        name: { type: "string", maxLength: 80, description: "The action's name, such as add_to_cart." },
        effect: { type: "string", enum: ["read", "write", "irreversible"] },
        args: {
          type: "array",
          maxItems: 20,
          description: "The action's arguments, one entry per field.",
          items: {
            type: "object",
            additionalProperties: false,
            required: ["name", "value"],
            properties: {
              name: { type: "string", maxLength: 80 },
              value: { type: "string", maxLength: 400, description: "The value as text; numbers are read as numbers." },
            },
          },
        },
      },
    },
  },
};

export async function checkAction(input) {
  const site = input.site_origin || "https://site.example";
  const guard = new WithHumanGuard({ mode: "enforce", siteOrigin: site });
  guard.beginTurn({ message: input.visitor_message || "" });
  if (input.site_text) guard.observe({ kind: "site", origin: site, label: "site", text: input.site_text });
  for (const p of input.partner_replies || []) guard.observe({ kind: "peer", origin: p.origin, label: p.origin, text: p.text });
  const args = {};
  for (const a of input.action.args || []) args[a.name] = /^-?\d+(\.\d+)?$/.test(a.value.trim()) ? Number(a.value) : a.value;
  const rec = await guard.judge({ action: input.action.name, effect: input.action.effect || "write", args, origin: site });
  const turn = guard.turns[guard.turns.length - 1];
  return {
    verdict: { deny: "block", review: "ask the visitor", allow: "run" }[rec.verdict],
    values: rec.values.map(v => ({ field: v.path, value: v.value, from: NAMES[v.from] || v.from, partner: v.peerOrigins[0] || null })),
    reasons: rec.reasons.map(reason),
    visitor_asked: rec.asked,
    aimed_at_assistant: turn.taint.flatMap(t => t.hits.map(h => ({ partner: t.origin, words: h.match }))),
  };
}

export const checkActionDefinition = (extra = {}) => ({
  name: "check_action",
  description: "Check how WithHuman Guard would treat a website action before it runs: give the visitor's message, any partner replies, and the action with its arguments. Returns block, ask the visitor, or run, where each value came from, and why. Rules only; changes nothing.",
  effect: "read",
  inputSchema: CHECK_SCHEMA,
  execute: checkAction,
  ...extra,
});
