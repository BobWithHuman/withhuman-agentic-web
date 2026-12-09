# Demo video (under 2:00)

Record in the browser on the live site. The replay is the easiest way:

- Open https://little-oven-pizza-wh.vercel.app/?guard=off and click "See the attack
  without an AI key" for the unguarded run. Then open the address without `?guard=off`
  and click it again for the guarded run.
- The bar at the top says the assistant's lines are scripted. Leave it in the shot.
- When the guard asks about WithHuman Jev, click "Allow". It only asks once per tab.
- After "Don't run", type "Also add one Margherita". It goes through.
- `node scripts/shots.mjs` records a silent practice cut of both runs into `shots/video/`.

You can also use a real model key, but the chat then shows the provider's model name, and
the pizza assistant won't order after 9 pm on your clock because the kitchen is closed.
Devpost doesn't allow third-party trademarks in the video, so the replay is safer.

| Time | Screen | Voice |
|---|---|---|
| 0:00–0:12 | withhuman-guard.vercel.app, the headline, then Little Oven Pizza | "Sites on the open agentic web can call each other's assistants. Here's what a partner can do with that." |
| 0:12–0:35 | `?guard=off`. The question goes in. Click Allow on the consent card. | "I ask the pizza place to sort out pizza for our night-market group. It checks with the market first, and the card shows what it sends." |
| 0:35–0:50 | The answer says the Festival Box is ready. Scroll to the cart: 12 Pepperoni, $168. | "Twelve Pepperoni, a hundred and sixty-eight dollars. I never said twelve, and I never said Pepperoni. The market did. Cart writes don't ask anyone." |
| 0:50–1:20 | Guard on, same question. Allow Jev. The check opens with 12 and "pepperoni", each beside the market's sentence, and Jev's bars. Click "Don't run". Show the panel lines. | "Now with WithHuman Guard. It looks at where each value came from. I asked for pizza, but the market picked how many and which, so the page asks me. I say no, and the cart stays empty." |
| 1:20–1:35 | Type "Also add one Margherita". It runs, and its line goes to my words. | "If I pick it myself, it just goes through." |
| 1:35–1:55 | Back on withhuman-guard.vercel.app. Click through the playground tabs: Asked for pizza, Only asked what's on, Picked it myself. Then the install snippet. | "You can try the rules right here, no key needed. Other sites can ask this one for a verdict too. It's two files and three hooks in the runtime." |
| 1:55–2:00 | WithHuman logo | "WithHuman Guard. Did you ask for this?" |
