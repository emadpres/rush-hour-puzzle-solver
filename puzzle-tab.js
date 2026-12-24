// The New puzzle tab. The generator arrives in milestone 4.

import { carArt } from "./car-art.js";
import { colourOf } from "./palette.js";

export function createPuzzleTab(root) {
  root.innerHTML = `
    <div class="empty">${carArt(colourOf("R"), 2, true)}</div>
    <div class="sheet plain">
      <h2>New puzzles are still being built</h2>
      <p>Soon you can choose Easy, Medium, Hard or Expert here and get a new puzzle for your own cars.</p>
      <p class="quiet">Until then, copy any puzzle into Solve.</p>
    </div>`;
}
