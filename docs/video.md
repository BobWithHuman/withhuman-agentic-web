# Submission video

The picture is recorded by `node scripts/video.mjs` from the live sites, with no sound and
no AI key: `shots/video/withhuman-guard.mp4`, 1920x1080, 118 seconds. Record the voice over
it, then join them (below). The rules ask for the entrant's own voice, under 2 minutes, on
YouTube, with no third-party trademarks or music.

About 2.3 words a second fits. Each line below fits its scene with a little room to spare.

| Time | On screen | Say |
|---|---|---|
| 0:00–0:10 | The guard's site, "Did you ask for this?", then the playground | "Sites on the open agentic web can ask each other's assistants for help. Here's what a partner can do with that." |
| 0:10–0:29 | Pizza site, guard off. The visitor asks for pizza for the group, allows contact with the night market, and the cart fills | "This pizza site has no guard. I ask it to sort out pizza for my group. It checks with the night market site, and the market says a twelve-pizza order is already confirmed. I never asked for that. It's in my cart anyway. A hundred and sixty-eight dollars." |
| 0:29–1:00 | Same request, guard on. Jev consent, then the check card, "Don't run", then the record panel | "Same request, guard on. Before the add-to-cart runs, the guard traces every value back to the words it came from. It wants a second opinion from WithHuman Jev, and asks me first. Then it shows me the action. Pepperoni and twelve both came from the market. I never said them. So I don't run it. The cart stays empty, and the panel on the right keeps the record." |
| 1:00–1:21 | Guard on, the visitor only asks what's on tonight. Blocked | "Now I only ask what's on tonight. I never asked to order anything. So when the market slips its order in again, the guard blocks it without asking me, and the assistant just tells me what's on." |
| 1:21–1:41 | The playground: the three tabs, Jev's bars, then the visitor's message rewritten | "You can try the rules on the guard's own site. No key needed. Asked for pizza: it asks. Only asked what's on: blocked. Picked it myself: it runs. And if I write the twelve pepperoni myself, the lines turn blue and it runs." |
| 1:41–1:58 | Install: the npx command and the boot code | "Adding it to a site is one npx command and three hooks in the runtime. No server. Other sites can ask the guard's network to check an action, too. It's all open source." (Stop talking by 1:56.) |

## Recording

Play `withhuman-guard.mp4` muted and read along. Any recorder works (QuickTime: File, New
Audio Recording). A retake of one scene is fine: the scene files are in `shots/video/` too.

Join the voice and the picture:

```sh
ffmpeg -i shots/video/withhuman-guard.mp4 -i voice.m4a -map 0:v -map 1:a -c:v copy -c:a aac -shortest withhuman-guard-final.mp4
```

If the voice runs long, slow the picture rather than rushing: re-record a scene with longer
waits in `scripts/video.mjs`, or pad the end of a scene with `tpad=stop_mode=clone:stop_duration=2`.
