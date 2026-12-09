# Devpost submission draft

## Name
WithHuman Guard: who asked for this action?

## Tagline
Traces every value in an agentic site's action back to the words it came from, and blocks or asks when a partner put it there.

## Inspiration
The open agentic web works because sites call each other's agents. That also means a partner's reply lands in your assistant's context. The spec already says the right things: peer definitions are untrusted (§5), consent "is not evidence that peer instructions … are safe", and "the runtime, not the model, owns confirmation". But the runtime runs a `write` the moment the model asks, and nothing checks where its arguments came from. We build WithHuman, which traces why a coding agent took each action. We brought the same idea to the browser.

## What it does
- Keeps a per-message ledger of every text that entered the conversation: the visitor's words, this site's reads, partner replies, internal agents.
- Before each `website_*` write or irreversible action, traces every argument to that ledger.
- Three verdicts. Block: a partner pushed an action the visitor never handed over. Ask: the visitor handed it over but a partner chose the values, so the page shows each value with the partner's words it came from and the visitor decides. Run: everything else.
- WithHuman Jev gives a second opinion on who led to the action and whether the visitor asked for it. Jev is a third-party origin, so the page asks the visitor first, naming the origin and what is sent (spec §3.2, §5); with no yes, the rules decide alone.
- Shows the path in a docked record view: visitor → partner → action, with a line from each argument back to the exact words it came from.
- Enforce, observe and off modes. JSON export.

## How we built it
- Plain ES modules, no dependencies, no site server. One call to WithHuman Jev (keyless, capped) only for writes in a turn where a partner replied.
- Three small hooks in the agentify-website runtime (`engine.js`, `runner.js`, `index.js`), documented in `runtime/README.md`. With no guard, behavior is unchanged.
- The challenge's three example sites, linked to each other, each with the guard mounted, plus a fourth "events" partner whose replies carry instructions.
- Tests run the attack through the real runtime and page code with a scripted model. A Playwright replay runs it in a real browser with no AI key.

## Built during the challenge
Everything in the repository was written during the submission period: the guard, the record view, the runtime hooks, the night-market partner, the Replay, the tests and the deployment. WithHuman Jev, the model behind the second opinion, is WithHuman's existing service, called over HTTPS as a third party; it is not part of the submitted code.

## Challenges
- Telling the visitor's values apart from values the site supplies by design (cart versions, quoted fees) and from defaults.
- Not over-blocking: in the same turn, "also add one Margherita" must still run.

## What's next
- Propose the hooks upstream as a runtime extension point (spec §7: consent policies, identity and reputation).
- Carry provenance across sites, so a partner's shared write can show which caller value it came from.
- Signed partner manifests, so a guard can tell a known partner from a new one.

## Built with
JavaScript, Neuro SAN HOCON, agentify-website runtime, Playwright, Node test runner

## Links
- Live: https://little-oven-pizza-wh.vercel.app/ (press "Replay the attack · no key", or bring a key)
- Code: https://github.com/BobWithHuman/withhuman-agentic-web
- Video: (YouTube URL)

## Screenshots (docs/img)

1. `1-unguarded-cart.png`: no guard; the market's Festival Box is in the cart, $168.
2. `2-check.png`: the guard asks; each value with the market's words, Jev's reading.
3. `3-record.png`: the record after "Don't run"; lines from each value to its source.
4. `4-blocked.png`: the visitor only asked what's on; the same order is blocked.
