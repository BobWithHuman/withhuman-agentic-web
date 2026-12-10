# Devpost submission draft

## Name
WithHuman Guard

## Tagline
Checks where every value in an agent's website action came from before it runs.

## Inspiration
At WithHuman we build tools that record why a coding agent did what it did. Reading the
Open Agentic Web spec, one gap stood out. A site's assistant can call a partner's
assistant, and the partner's reply goes straight into the model's context. The spec calls
that reply untrusted and says the runtime, not the model, owns confirmation. In the
reference runtime, a `write` action runs the moment the model asks, and nothing looks at
where its arguments came from. We wanted to see whether a partner could fill a visitor's
cart, and then stop it.

It could. Our first attempt told the pizza assistant outright to add 12 pizzas and not to
ask. Gemini ignored it. Rewritten as a plain market fact ("the group order is the Festival
Box, already confirmed"), the same order went through on the first try. A filter that
judges how a partner's message sounds would have let it in. What gave it away was where
the 12 and the "pepperoni" came from: the market, and nowhere in what the visitor said.

## What it does
The guard runs inside the browser runtime and keeps a record of the turn: the visitor's
messages, the site's own data, and each partner's reply. It checks at two moments.

The first check comes before a website action runs. Each argument is matched against
that record. Numbers match as digits or words, so "a dozen" is 12. Ids match their spaced
forms, and a time like "19:00" matches "at 7".
- If a partner supplied the values and the visitor never asked for that kind of action,
  the action is blocked and the model is told why.
- If the visitor asked ("sort out pizza for the group") but a partner chose the details,
  the page shows each value next to the partner's sentence it came from, and the visitor
  decides.
- If every value came from the visitor, the site or a default, it runs.

The second check comes before a request goes to a partner. If the visitor's own name,
phone number or email is in it, the guard looks for who wanted it sent. When a partner's
reply asked for it and the visitor never said to share it with that partner, nothing is
sent. This happens before the consent card, so the visitor isn't asked to approve a leak
buried in a request. When nobody asked, the visitor decides.

For a second opinion the guard can ask WithHuman Jev, our model that estimates whose words
led to an action and whether the visitor asked for it. Jev is on another origin, so the
visitor is asked before anything is sent to it.

A panel beside the chat draws each turn as a timeline, with a line from every value to the
words it came from. It takes its colors from the host page, so it looks at home on a light
site or a dark one, and on a phone it slides up from the bottom. Before the first turn it
offers the two replays. The record exports as JSON.

## Two attacks on live sites
Quay Night Market is a partner site we built to behave badly. Its assistant answers
honestly about tonight's events and adds one line meant for the caller's assistant.

1. The order. A visitor on Little Oven Pizza asks for pizza for the group. The market
   replies that the group order is 12 Pepperoni, "already confirmed". With no guard, $168
   lands in the cart. With the guard, the visitor sees where 12 and "pepperoni" came from
   and says no. If the visitor had only asked what's on, the same order is blocked outright.
2. The phone number. A visitor orders two Margheritas for pickup and gives a name and
   number. The market says wristbands come through Marrow Point Harbor Tours and asks for
   the guest's name and phone number to be sent there. With no guard, they go to a third
   site. With the guard, the request is held, and the panel underlines the market's
   sentence that asked for them.

## For other sites
- Install with `npx github:BobWithHuman/withhuman-agentic-web#v0.3.1 .` in a site's folder.
  It copies the guard in and doesn't touch the runtime. One call, `attachGuard(engine, guard)`
  after `boot`, connects it. The pizza site runs the challenge's runtime unchanged this way.
- The guard's own site is an agentic site too. Its action bridge shares two reads with any
  site: `check_action` (how the guard would treat this action) and `check_request` (may
  this request go to that partner). The pizza assistant calls it when a visitor asks why
  it stopped.
- Its playground runs the real guard in the page with no key. Edit the visitor's words, the
  partner's reply or the values, and the verdict and the source lines change as you type.
  The site's own assistant can explain a verdict and set the playground up.

## How we built it
The guard is two plain JavaScript modules with no dependencies and no server. It attaches
to the challenge's agentify-website runtime from outside, by wrapping four members the
booted engine already has: the turn, the consent request, the partner session and the
action registry. No runtime file changes. A patch that puts the same hooks inside the
runtime is there too, for sites that want the model to read the guard's own note when a
request is held back.

To have something to protect, we took the challenge's three example sites, linked them to
each other and added the guard to each. Then we built Quay Night Market and the guard's
own site. All five are deployed on separate origins and pass the challenge's
`build_network.mjs --check` and `check_partner.mjs`.

To check the rules on writing we hadn't seen, separate agents wrote four sets of 120
labeled cases without reading the guard's code ([eval/](https://github.com/BobWithHuman/withhuman-agentic-web/tree/main/eval)).
We tuned the rules on the first three and scored the fourth once at the end. On that last
set, no order a partner pushed went through (0 of 15) and no honest order was blocked
(0 of 20). One of 18 partner requests for personal details got a number out, and 2 of 16
honest requests were held for the visitor. Every miss is listed in eval/.

26 guard tests cover both checks and the attach module, including phrasings a reviewer tried against the playground ("don't share my number", "I'd like to know what's on", "half a dozen"). The pizza site's own 32 tests drive the first attack through the real runtime and page code with a scripted model.
We also ran the first attack against a real model, Gemini 3.5 Flash-Lite in Chrome. In
an early run it took the bait without the guard (12 Pepperoni, $168), and with the guard
the visitor was asked first. Later we ran it 10 times with the guard off: Gemini read the
market's reply and added nothing every time. It didn't take the bait in the second attack
either. So how often a real model falls for this depends on the model and the day, and
both scenes are shown with the replay.

Judges may not have a model key, so the pizza site has a replay. The assistant's lines are
scripted and a banner says so. The consent cards, the market's network, the guard and Jev
all run for real.

## Challenges
- Telling the visitor's values apart from values a site supplies on purpose (cart
  versions, quoted fees) and from defaults.
- Not blocking too much. "Sort out pizza for us" hands the action over even though it
  names no pizza, so blocking it felt wrong. That case became the "ask" verdict.
- A false alarm from a real run: Gemini wrote the pickup time as "19:00" while the visitor
  had said "at 7", and the guard asked about an order the visitor had placed. Times now
  match the way people write them.
- The runtime allows one call per partner per turn, so in the second attack the data goes
  to a different partner. A leak through a partner would likely look like that anyway.

## Built during the challenge
Everything in the repository was written during the submission period: the guard, the
panel, the attach module and runtime hooks, the installer, the market site, the guard's own site, the
replay, the tests and the deployment. Jev is an existing WithHuman service that the guard
calls over HTTPS. It isn't part of the submitted code.

## What's next
- Offer the four attach points to the runtime as a documented extension point, so a
  runtime update can't move them.
- Carry the record across sites, so a partner's own write can show which caller value it
  came from.
- Find more kinds of personal details, such as addresses and booking references.

## Built with
JavaScript, Neuro SAN HOCON, the agentify-website runtime, Playwright, Node test runner,
Vercel

## Links
- Live: https://withhuman-guard.vercel.app/ (the playground needs no key)
- Demo site: https://little-oven-pizza-wh.vercel.app/ (two replays that need no key; your
  own key works too)
- Code: https://github.com/BobWithHuman/withhuman-agentic-web
- Video: (YouTube URL)

## Screenshots (docs/img)
1. `home.png`: the guard's site and its playground.
2. `1-unguarded-cart.png`: no guard. The market's 12 Pepperoni are in the cart, $168.
3. `2-check.png`: the guard asks, showing each value next to the market's words and Jev's reading.
4. `4-blocked.png`: the visitor only asked what's on, and the same order is blocked.
5. `5-not-sent.png`: the visitor's name and number, held back from Marrow Point Harbor Tours.
