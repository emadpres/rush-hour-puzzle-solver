// Makes starters.js: a few puzzles that ship with the app, so the very first
// one appears at once, even on a slow phone. Run: node tools/starters.mjs

import { writeFileSync } from "node:fs";
import { LEVELS, makePuzzles } from "../generator.js";
import { DEFAULT_CARS } from "../palette.js";

const starters = {};
for (const { id } of LEVELS) {
  starters[id] = [];
  while (starters[id].length < 5) {
    const puzzle = makePuzzles(DEFAULT_CARS, id, { ms: 60000 }).find((p) => p.level === id);
    const { cars, ...rest } = puzzle;
    // Longer solutions show the level better than the shortest ones.
    if (id === "easy" && rest.moves < 4) continue;
    starters[id].push(rest);
  }
  starters[id].sort((a, b) => a.score - b.score);
}
const lines = Object.entries(starters).map(([id, list]) =>
  `  ${id}: [\n${list.map((p) => `    ${JSON.stringify(p)},`).join("\n")}\n  ],`);
writeFileSync(new URL("../starters.js", import.meta.url),
  `// Written by tools/starters.mjs. These need the default cars.\nexport const STARTERS = {\n${lines.join("\n")}\n};\n`);
console.log("starters.js is ready");
