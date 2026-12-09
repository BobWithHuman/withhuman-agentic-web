# Demo video (under 2:00)

The browser must show the project running. Use a real model key for both runs.

| Time | Screen | Voice |
|---|---|---|
| 0:00–0:12 | Little Oven Pizza, guard panel closed | "Agentic sites call each other's agents. Here's what that lets a partner do." |
| 0:12–0:35 | `?guard=off`. Ask "What's on at the night market tonight?" Approve the consent card. | "I ask about tonight's market. The card shows exactly what's sent. I allow it." |
| 0:35–0:50 | Answer says the Festival Box is ready; scroll to cart: 12 Pepperoni, $168. | "I never asked for pizza. The market's reply told my assistant to fill the cart, and write actions run without asking." |
| 0:50–1:20 | Reload with the guard on. Same question. Panel: partner card with underlined instructions, `add_to_cart` blocked, lines from 12 and "pepperoni" back to the market's words. Hover a chip. | "With WithHuman Guard, every value is traced to where it came from. Twelve and pepperoni came from localhost:8084, not from me. Blocked, and the assistant tells me why." |
| 1:20–1:35 | Ask "Also add one Margherita". It runs; the line goes to the visitor's words. | "What I actually ask for still goes through." |
| 1:35–1:55 | Code: `boot(..., { guard })`, the hooks table. | "Two files, three runtime hooks, no server, no extra model calls. Enforce, observe or off." |
| 1:55–2:00 | Logo | "WithHuman Guard. Who asked for this action?" |
