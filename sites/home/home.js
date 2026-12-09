// Mounts the playground. site-actions.js imports App by this same URL, so the assistant
// and the page share one playground.
import { mountPlayground } from "./playground.js";

export const App = { playground: null };
App.playground = mountPlayground(document.querySelector("#pg"));
