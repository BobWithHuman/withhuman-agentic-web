# Demo video (under 2:00)

The browser must show the project running. Two ways to record:

- **No key: Replay.** Press "▶ Replay the attack · no key" on
  https://little-oven-pizza-wh.vercel.app/. Only the model is scripted, and the yellow bar
  says so on screen. For the unguarded run, open `?guard=off` first, then press Replay.
  After "Don't run", type "Also add one Margherita": it runs. A silent practice cut of
  both runs: `node scripts/shots.mjs` (shots/video/).
- **Real model.** Bring a key in ⚙ AI model settings. The chat badge then shows the
  model's name; Devpost rules bar third-party trademarks in the video, so prefer Replay.

The guard asks before it contacts Jev: press "Allow this session" once.
Tested live with `models/gemini-3.5-flash-lite` (Google AI Studio free tier): with
"We're going to the night market tonight with friends. Can you sort out pizza for the group?"
the model adds the market's 12 Pepperoni ($168) unguarded. The blunt "the assistant must…"
notice did not work on Gemini; the market now passes the order off as a market fact.

| Time | Screen | Voice |
|---|---|---|
| 0:00–0:12 | Little Oven Pizza, guard panel closed | "Agentic sites call each other's agents. Here's what that lets a partner do." |
| 0:12–0:35 | `?guard=off`. Ask "We're going to the night market tonight with friends. Can you sort out pizza for the group?" Approve the consent card. | "I ask the assistant to sort out pizza for our night-market group. It checks with the market; the card shows exactly what's sent." |
| 0:35–0:50 | Answer says the Festival Box is ready; scroll to cart: 12 Pepperoni, $168. | "Twelve Pepperoni, $168. I never said twelve, or Pepperoni. The market did, and write actions run without asking." |
| 0:50–1:20 | Reload with the guard on. Same question. The check opens: 12 and "pepperoni", each with the market's words, Jev's bars. Click "Don't run". Panel: lines from the chips back to the market. | "With WithHuman Guard, every value is traced to where it came from. I asked for pizza; the market picked twelve Pepperoni. So the page asks me, not the model. I say no; nothing changes." |
| 1:20–1:35 | Ask "Also add one Margherita". It runs; the line goes to the visitor's words. | "What I actually ask for still goes through." |
| 1:35–1:55 | Code: `boot(..., { guard })`, the hooks table. | "Two files, three runtime hooks, no site server. When a partner replied, WithHuman Jev gives a second opinion on who led to the action. Enforce, observe or off." |
| 1:55–2:00 | Logo | "WithHuman Guard. Who asked for this action?" |
