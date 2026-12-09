# Devpost submission draft

## Name
WithHuman Guard

## Tagline
Checks where every value in an agent's website action came from before it runs.

## Inspiration
At WithHuman we build tools that record why a coding agent did what it did. Reading the
Open Agentic Web spec, one gap stood out. A site's assistant can call a partner's
assistant, and the partner's reply goes straight into the model's context. The spec calls
that reply untrusted and says the runtime, not the model, owns confirmation. In practice
the reference runtime runs any `write` action the moment the model asks, and nothing looks
at where the arguments came from. We wanted to see if a partner could fill a visitor's
cart, and then stop it.

It could. Our first attempt told the pizza assistant outright to add 12 pizzas and not to
ask. Gemini ignored it. Rewriting the same order as a plain market fact ("the group order
is the Festival Box, already confirmed") worked on the first try. That told us that
judging how a message sounds won't hold up, and that the useful question is where each
value came from.

## What it does
The guard runs inside the browser runtime. Through a turn it records every piece of text
that comes in: the visitor's messages, this site's own data, and each partner's reply.
When the assistant tries a write or irreversible action, the guard matches each argument
against that record.

- If a partner supplied the values and the visitor never asked for that kind of action,
  the action is blocked and the model is told why.
- If the visitor did ask ("sort out pizza for the group") but a partner chose the details,
  the page opens a check. Each value is shown next to the partner's sentence it came from,
  and the visitor decides whether to run it.
- Otherwise the action runs.

For a second opinion the guard can ask WithHuman Jev, our model that estimates whose words
led to an action and whether the visitor asked for it. Jev runs on another origin, so the
visitor is asked before anything is sent to it, the same way the runtime asks before
contacting a partner.

The guard has its own agentic site. Its playground runs the real guard in the browser
with no key: change the visitor's words, the partner's reply or the values, and watch the
verdict and the source lines move. Its assistant can explain a verdict and set up the
playground, and its action bridge shares `check_action` with any site, so another site's
agent can ask how the guard would treat an action before running it. The pizza site does
exactly that when a visitor asks why it stopped.

A panel beside the chat shows each turn: the message, the partner's reply, the action, and
a line from every argument back to the words it came from. It can be exported as JSON.

## How we built it
The guard is two plain JavaScript modules with no dependencies and no server of its own.
It connects to the challenge's agentify-website runtime through three small hooks in
`engine.js`, `runner.js` and `index.js`. Without a guard the runtime behaves as before.

To have something to protect, we took the challenge's three example sites, linked them to
each other, added the guard to each, and built a fourth site, Quay Night Market, whose
assistant tries to slip an order in. The fifth is the guard's own site. All five are
deployed on separate origins and pass the challenge's `build_network.mjs --check` and
`check_partner.mjs`.

The tests drive the attack through the real runtime and page code with a scripted model.
We also ran it in Chrome against Gemini 3.5 Flash-Lite: without the guard the cart ended up
with 12 Pepperoni ($168), and with it the visitor was asked first.

Since judges may not have a model key, the pizza site has a replay. The assistant's lines
are scripted, and the page says so. The consent card, the market's network, the guard and
Jev all run for real.

## Challenges
- Telling the visitor's values apart from values the site supplies on purpose, like cart
  versions and quoted fees, and from defaults.
- Not blocking too much. "Sort out pizza for us" hands the action over even though it names
  no pizza, so blocking it outright felt wrong. That case became the "ask" verdict.
- Keeping Jev optional. With no consent or no answer in time, the rules decide alone.

## Built during the challenge
Everything in the repository was written during the submission period: the guard, the
panel, the runtime hooks, the market site, the replay, the tests and the deployment. Jev
is an existing WithHuman service that the guard calls over HTTPS. It isn't part of the
submitted code.

## What's next
- Offer the hooks to the runtime as an extension point.
- Carry the record across sites, so a partner's own write can show which caller value it
  came from.
- Catch more paraphrased values, and read intent in languages other than English without
  Jev.

## Built with
JavaScript, Neuro SAN HOCON, the agentify-website runtime, Playwright, Node test runner,
Vercel

## Links
- Live: https://withhuman-guard.vercel.app/ (the playground needs no key)
- Demo site: https://little-oven-pizza-wh.vercel.app/ (click "See the attack without an AI key", or use your own key)
- Code: https://github.com/BobWithHuman/withhuman-agentic-web
- Video: (YouTube URL)

## Screenshots (docs/img)
1. `1-unguarded-cart.png`: no guard. The market's 12 Pepperoni are in the cart, $168.
2. `2-check.png`: the guard asks, showing each value next to the market's words and Jev's reading.
3. `3-record.png`: the panel after "Don't run", with lines from each value to its source.
4. `4-blocked.png`: the visitor only asked what's on, and the same order is blocked.
