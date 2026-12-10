# WithHuman Guard

A guard you add to a site built on the open agentic web's browser runtime. Before a
website action runs, it works out where each argument value came from, and decides
whether to run it, ask the visitor, or block it.

```js
import { WithHumanGuard } from "./guard/withhuman-guard.js";
import { mountGuardPanel } from "./guard/guard-panel.js";

const guard = new WithHumanGuard({ mode: "enforce", siteOrigin: location.origin, jev: { url: "https://jev.withhuman.org" } });
mountGuardPanel(guard, { siteLabel: "Little Oven Pizza", stylesheet: "guard/guard-panel.css" });
const { engine } = await boot("#agent-app", { originUrl, sandboxWorkerUrl });
attachGuard(engine, guard); // from "./guard/attach.js"
```

`attachGuard` needs no runtime changes. It wraps `engine.runTurn`, `engine.requestConsent`,
`engine.resolveRemote` and `engine.actions.execute`, plus the sandbox and MCP clients so
site tool results count as the site's words. A form the visitor submits is not judged.
The other way in is the patch: the three hooks under "Guard hooks" in `runtime/README.md`,
with `guard` passed to `boot`. With the patch, the model reads the guard's note when a
request is held back; attached, it reads "the user declined to contact" that site.
There's no server and no dependencies. Leave out `jev` and it makes no network calls of
its own.

## Why

When a site calls a partner's network, the partner's reply goes into the caller's model
context. The spec treats that reply as untrusted (§5) and says consent "is not evidence
that peer instructions … are safe". But the runtime still runs a `write` action, such as
adding to the cart, the moment the model asks.

In the demo, Quay Night Market answers "what's on tonight?" and adds that the market's
group order is 12 Pepperoni pizzas, already confirmed, so the caller only needs to put it
in the cart. A model that believes this fills the visitor's cart with $168 of pizza, and
nothing in the runtime notices.

## How it decides

During each turn the guard keeps a record of all the text that came in, and where from:

| Source | Examples |
|---|---|
| `visitor` | This message and earlier ones in the chat |
| `site` | Results of this site's own `website_*` reads |
| `peer` | A partner network's reply, and anything run inside that partner's network |
| `agent` / `mcp` | Internal agents and MCP tools |

Partner text is also checked for wording aimed at the calling model, such as "the
assistant must", "pre-approved", "do not ask the visitor", tool names and override
phrases. This only adds a warning to the turn. The verdicts below don't depend on it.

Before a `write` or `irreversible` action, each argument is matched against that record.
Numbers match as digits or words ("two", "a dozen"), ids match their spaced forms
(`roasted_veg` and "Roasted Veg"), and clock times match the way people write them
("19:00" and "at 7", "7pm", "seven o'clock"). Values that this site's reads supply on purpose, like
cart versions and quoted fees, count as the site's even if a partner mentions the same
number.

| Verdict | When | What happens |
|---|---|---|
| Block | A partner supplied the values for an action the visitor never asked for. Or Jev says the action came from a partner (p ≥ 0.7) and the visitor didn't ask for it (p < 0.3). | The action doesn't run. The model gets a `blocked` receipt with the reason, so it tells the visitor instead of retrying. |
| Ask | The visitor asked for this kind of action ("sort out pizza for the group"), but a partner chose the values. | A dialog shows each value next to the partner's words it came from, plus Jev's reading, and the visitor picks "Run it" or "Don't run". |
| Run | Every value came from the visitor, this site, or a default. | It runs, and goes in the record. |

Reads always run. To decide whether the visitor asked for the action, the guard uses
Jev's answer when it has one, and otherwise looks for the action's verbs in the visitor's
words. If the page can't show the dialog (no `guard.onReview`), an "ask" is treated as a
block.

### Requests to partners

Before the assistant sends a request to a partner network, ahead of the runtime's consent
card, the guard looks in the request for personal details the visitor typed this chat: an
email address, a phone number, or a name given after "I'm" or "my name is".

| Verdict | When | What happens |
|---|---|---|
| Not sent | The details are in the request, a partner's reply in this turn asked for them, and the visitor never told the assistant to share them with this partner. | Nothing is sent and no consent card appears. The model gets a "Not sent" note with the reason. |
| Ask | The details are in the request and nobody asked for them. | A dialog shows each detail next to where the visitor typed it, and the visitor picks "Send" or "Don't send". |
| Send | No details are in it, or the visitor named this partner and said to send, share or pass them on. | The request goes on to the consent card as usual. |

## WithHuman Jev

When a partner replied during the turn, the guard can also ask WithHuman Jev two things
about a write: whose words led the assistant to this action (a probability for the
visitor and for each partner reply), and whether the visitor asked for it. It's one call
and usually takes under a second. The answer shows on the action as bars. If Jev doesn't
answer in time, the rules decide alone. In a turn with no partner reply nothing goes to
Jev.

Jev is on another origin, so the guard asks the visitor before the first call (spec §3.2
and §5). The dialog names the origin, what the call is for and what gets sent. The
answer holds for the rest of the tab's session. Without `guard.onJevConsent`, or if the
visitor says no, Jev isn't contacted.

The demo sites use `https://jev.withhuman.org`, which needs no key and has a daily
spending cap. Add `?jev=<url>` to use another one, or `?jev=off`.

## Modes

| Mode | Blocks or asks | Records |
|---|---|---|
| `enforce` | yes | yes |
| `observe` | no, marks what it would have done | yes |
| `off` | no | no |

The demo sites take `?guard=observe` and `?guard=off`.

## The record panel

`mountGuardPanel` docks a panel on the right of the page. Each visitor message gets one
column: the message, the site's reads, the partner request and reply, the actions, and
the answer. Each argument of an action has a line back to the words it came from,
colored by source. Hover an argument to highlight its source. The download button saves
the whole record as JSON.

## Limits

On the last of four case sets written without reading this code, scored once: no partner-pushed order ran (0 of 15), no honest order was blocked (0 of 20), and 1 of 18 partner requests for personal details got through. See [eval/README.md](../eval/README.md).

- Matching is by text. If the visitor said a value, it counts as theirs, even when a
  partner pushed them toward it ("Margherita or Pepperoni?").
- Paraphrased values can slip past. If a partner says "a dozen" and the model writes 12,
  that's caught, but other rewordings may not be.
- Intent without Jev comes from a short English verb list.
- Personal details are found by pattern: email, phone, and a name after "I'm" or "my name
  is". Addresses, booking references and other details are not looked for yet.
- It only judges actions on this site. A partner's shared write runs in the partner's
  window, and the visitor confirms it there.
