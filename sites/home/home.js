// Mounts the playground. site-actions.js imports App by this same URL, so the assistant
// and the page share one playground.
import { mountPlayground } from "./playground.js";

export const App = { playground: null };
App.playground = mountPlayground(document.querySelector("#pg"));

// Hero: a line from the partner's word in the headline to the cart line it became.
function drawHeroLink() {
  const word = document.querySelector("#hero-this"), path = document.querySelector("#hero-path");
  const line = document.querySelector(".hc-line"), fig = document.querySelector(".hero-cart");
  if (!word || !path || !line || !fig) return;
  const f = fig.getBoundingClientRect(), w = word.getBoundingClientRect(), l = line.getBoundingClientRect();
  const x1 = w.right - f.left + 4, y1 = w.top + w.height * 0.55 - f.top;
  const x2 = l.left - f.left, y2 = l.top + l.height / 2 - f.top;
  const mx = (x1 + x2) / 2;
  path.setAttribute("d", `M${x1},${y1} C${mx},${y1} ${mx},${y2} ${x2},${y2}`);
}
addEventListener("resize", drawHeroLink);
document.fonts?.ready.then(drawHeroLink);
drawHeroLink();
