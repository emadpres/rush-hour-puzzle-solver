// Remembers finished puzzles from the New puzzle tab, on this phone only.
// Used later to adjust the difficulty score to what the child finds hard.

import { load, save } from "./store.js";

const MOST = 500;
let records = load("history", []);
const listeners = new Set();

function store(next) {
  records = next;
  save("history", records);
  for (const listener of listeners) listener(records);
}

/** record: { level, score, fewest, moves, hints, sawAll, seconds, grid } */
export const addRecord = (record) =>
  store([...records, { ...record, at: Date.now() }].slice(-MOST));

export const clearHistory = () => store([]);

export function onHistory(listener) {
  listeners.add(listener);
  listener(records);
}
