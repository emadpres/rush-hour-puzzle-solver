// The cars a child can choose from. Each letter is the car's id in the grid.

import { t } from "./i18n.js";

export const PALETTE = [
  { id: "R", name: "red", colour: "#e5322d" },
  { id: "A", name: "orange", colour: "#ff8a1f" },
  { id: "B", name: "yellow", colour: "#ffd21f" },
  { id: "C", name: "lime", colour: "#9ed62b" },
  { id: "D", name: "green", colour: "#1f8f4a" },
  { id: "E", name: "turquoise", colour: "#25c3b8" },
  { id: "F", name: "light blue", colour: "#6cc5ff" },
  { id: "G", name: "blue", colour: "#2f6df0" },
  { id: "H", name: "purple", colour: "#8c45d8" },
  { id: "I", name: "pink", colour: "#ff7fbb" },
  { id: "J", name: "brown", colour: "#94603a" },
  { id: "K", name: "beige", colour: "#dcc39a" },
  { id: "L", name: "white", colour: "#f7f7f4" },
  { id: "M", name: "grey", colour: "#9aa3a8" },
  { id: "N", name: "black", colour: "#24272b" },
  { id: "O", name: "wine red", colour: "#8c1f3f" },
];

// A common set: 12 cars and 4 trucks. "My cars" in Settings changes this.
const TRUCKS = ["B", "E", "G", "H"];
export const DEFAULT_CARS = PALETTE.map(({ id }) => ({ id, len: TRUCKS.includes(id) ? 3 : 2 }));

const byId = new Map(PALETTE.map((entry) => [entry.id, entry]));

export const colourOf = (id) => byId.get(id)?.colour ?? "#cccccc";

/** "orange car" or "purple truck". */
export function nameOf({ id, len }) {
  const colour = t(byId.get(id)?.name ?? id);
  return len === 3 ? t("{colour} truck", { colour }) : t("{colour} car", { colour });
}
