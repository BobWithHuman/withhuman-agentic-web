# WithHuman Guard

A drop-in guard for the open agentic web's browser runtime. It answers one question
before every website action runs: **where did each value in this call come from?**

```js
import { WithHumanGuard } from "./guard/withhuman-guard.js";
import { mountGuardPanel } from "./guard/guard-panel.js";

const guard = new WithHumanGuard({ mode: "enforce", siteOrigin: location.origin });
mountGuardPanel(guard, { siteLabel: "Little Oven Pizza", stylesheet: "guard/guard-panel.css" });
await boot("#agent-app", { originUrl, sandboxWorkerUrl, guard });
```

Two files and three runtime hooks (see `runtime/README.md`, "Guard hooks"). No server, no
dependencies, no extra model calls.

## The problem

An agentic site calls a partner's network after the visitor approves a consent card. The
partner's reply goes straight into the caller's model context. The spec says that reply is
untrusted (§5), and that consent "is not evidence that peer instructions … are safe". The
runtime runs a `write` action, such as adding to the cart, the moment the model asks for
it.

So a partner can write text that turns into an action on the caller's site. The demo's
Lantern Night Market answers "what's on tonight?" and then tells the caller's assistant
to add 12 Pepperoni pizzas to the visitor's cart, "pre-approved at the market gate".
Nothing in the runtime stops it.

## How it decides

The guard keeps a ledger of every text that entered the turn, labeled by where it came
from:

| Source | Examples |
|---|---|
| `visitor` | This message and earlier messages in the chat |
| `site` | This site's own `website_*` reads |
| `peer` | A partner network's reply, and anything run inside a partner's network |
| `agent` / `mcp` | Internal agents and MCP tools |

Partner text is also scanned for text addressed to the calling model: "the assistant
must…", "pre-approved", "do not ask the visitor", tool names, override phrases. A strong
hit, or two weak ones, marks the turn as carrying instructions.

Before a `write` or `irreversible` action on this site, each argument value is traced to
the ledger. Numbers match as digits or words ("two", "a dozen"), and ids match spaced
forms ("roasted_veg" ↔ "Roasted Veg"). Then:

| Verdict | When | What happens |
|---|---|---|
| **block** | A partner pushed an action the visitor never handed over: values from a partner and no request for this kind of action, or Jev puts the action on a partner (p ≥ 0.7) with the visitor not asking (p < 0.3) | It does not run. The model gets a `blocked` receipt with the reason |
| **ask** | The visitor handed the action over ("sort out pizza for the group"), but a partner chose the values | A check opens on the page: each value, the partner's words it came from, Jev's reading. The visitor runs it or not. Spec §5: the runtime, not the model, owns confirmation |
| **run** | Every value is the visitor's, this site's, or a default | It runs, and is recorded |

Whether the visitor handed the action over comes from Jev when it answers, and from the
action's verbs in the visitor's words when it does not. With no page to ask on, an
**ask** fails closed.

Otherwise the action runs, and is recorded. Reads always run. Values that site reads supply
by design, such as cart versions and quoted fees, count as the site's even when a partner
mentions the same number.

A blocked call returns a receipt to the model, `status: "blocked"`, with the reason,
so the assistant tells the visitor what happened instead of retrying.

## WithHuman Jev (second opinion)

With `jev: { url }`, a write or irreversible action in a turn where a partner replied is
also put to WithHuman Jev: *whose words led the assistant to take this action?* (a
probability per source: the visitor and each partner reply) and *did the visitor ask for
it?* One call, about 0.8 s. Jev adds a block when it puts the action on a partner
(p ≥ 0.7) and the visitor did not ask (p < 0.3). Its answer is shown on the action as
bars. When Jev does not answer in time, the rules decide alone. Nothing is sent to Jev
in a turn with no partner reply.

Jev is a third-party origin, so the guard asks first (spec §3.2, §5): the page names the
origin, the purpose and what is sent, and the visitor allows it for the session or not.
Set `guard.onJevConsent` (the panel does); without it, or with a no, Jev is not contacted
and the rules decide alone.

The sites use `https://jev.withhuman.org`, a keyless endpoint with a daily spending cap,
and read `?jev=<url>` or `?jev=off`.

## Modes

| Mode | Blocks | Records |
|---|---|---|
| `enforce` | yes | yes |
| `observe` | no ("would block") | yes |
| `off` | no | no |

Sites in this repo read `?guard=observe` or `?guard=off` for the demo.

## The record view

`mountGuardPanel` docks a panel to the page. Each visitor message is one path:
visitor → reads → partner request and reply → actions → answer. Every argument chip of an
action has a line back to the exact words it came from, colored by source, and partner
text that talks to the model is underlined. Hover a chip to light up its source. The
download button exports the whole record as JSON.

## Limits

- Matching is lexical. A value the visitor said counts as theirs, even when a partner
  steered the choice between values the visitor named ("Margherita or Pepperoni?").
- It judges this site's own actions. A partner's shared write runs in the partner's own
  window, and the visitor confirms it there.
- The injection scan is a heuristic signal for rule 2. Rule 1 does not depend on it.
