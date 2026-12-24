// Makes the printable PDFs in print/. Needs rsvg-convert (librsvg).
// Run: node tools/print.mjs

import { execFileSync } from "node:child_process";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { PRINTED_MARKERS } from "../geometry.js";
import { PALETTE, DEFAULT_CARS } from "../palette.js";

// The black and white squares inside markers 0 to 3 of DICT_4X4_50.
const BITS = ["1011010100110010", "0000111110011010", "0011001100101101", "1001100101000110"];
const CORNER = ["Top left", "Top right", "Bottom right", "Bottom left"];

const text = (x, y, words, size = 4, more = "") =>
  `<text x="${x}" y="${y}" font-size="${size}" ${more}>${words}</text>`;
const page = (body) =>
  `<svg xmlns="http://www.w3.org/2000/svg" width="210mm" height="297mm" viewBox="0 0 210 297" font-family="Helvetica, Arial, sans-serif" fill="#111"><rect width="210" height="297" fill="#fff"/>${body}</svg>`;

function marker(id, x, y, size) {
  const cell = size / 6;
  const white = [...BITS[id]].map((bit, i) => bit === "1"
    // A hair larger, so no black line shows between two white squares.
    ? `<rect x="${x + cell * (1 + (i % 4)) - 0.02}" y="${y + cell * (1 + Math.floor(i / 4)) - 0.02}" width="${cell + 0.04}" height="${cell + 0.04}" fill="#fff"/>` : "").join("");
  return `<rect x="${x}" y="${y}" width="${size}" height="${size}" fill="#000"/>${white}`;
}

function ruler(x, y) {
  const ticks = Array.from({ length: 11 }, (_, i) =>
    `<path d="M${x + i * 10} ${y - (i % 5 ? 2 : 3.5)}V${y}" stroke="#111" stroke-width=".3"/>`).join("");
  return `<path d="M${x} ${y}h100" stroke="#111" stroke-width=".4"/>${ticks}` +
    text(x + 103, y, "must be exactly 10 cm (3.9 in)", 3.6);
}

function board() {
  const cell = 25;
  const left = 30; // where the 6 x 6 grid starts
  const top = 58;
  const lines = [1, 2, 3, 4, 5].map((i) =>
    `<path d="M${left + i * cell} ${top}v150M${left} ${top + i * cell}h150" stroke="#b9b4aa" stroke-width=".35"/>`).join("");
  const markers = Object.entries(PRINTED_MARKERS).map(([id, [[x, y]]]) =>
    marker(id, left + x * cell, top + y * cell, 0.75 * cell)).join("");
  const exit = left + 6 * cell + 5;
  const middle = top + 2.5 * cell;
  return page(
    text(30, 17, "Car puzzle test board", 7, 'font-weight="bold"') +
    text(30, 24, "Print this page at 100% (“actual size”), not “fit to page”.", 3.8) +
    `<rect x="${left}" y="${top}" width="150" height="150" fill="none" stroke="#8d887e" stroke-width=".7"/>` +
    lines + markers +
    `<path d="M${exit} ${middle - 6}l6 6l-6 6M${exit + 6} ${middle - 6}l6 6l-6 6" fill="none" stroke="#8d887e" stroke-width="1.4"/>` +
    ruler(30, 262) +
    text(30, 272, "Keep the four corner markers flat, clean and uncovered. The app uses them to find the board.", 3.6) +
    text(30, 278, "One square is 2.5 cm (1 in).", 3.6));
}

function paperCars() {
  const lengths = new Map(DEFAULT_CARS.map(({ id, len }) => [id, len]));
  const sorted = [...PALETTE].sort((a, b) => lengths.get(a.id) - lengths.get(b.id));
  let x = 20;
  let y = 48;
  const shapes = sorted.map(({ id, name, colour }) => {
    const wide = lengths.get(id) * 25 - 4;
    if (x + wide > 192) {
      x = 20;
      y += 31;
    }
    const shape =
      `<rect x="${x}" y="${y}" width="${wide}" height="21" rx="3" fill="${colour}" stroke="#777" stroke-width=".25" stroke-dasharray="1.2 1"/>` +
      text(x + 1, y + 25, name, 3.2, 'fill="#555"');
    x += wide + 8;
    return shape;
  }).join("");
  return page(
    text(20, 22, "Paper cars", 7, 'font-weight="bold"') +
    text(20, 30, "Print in colour at 100% and cut them out. Glue them on cardboard to make them easier to move.", 3.8) +
    text(20, 36, "In the app, set the car height to 0 for flat paper cars.", 3.8) + shapes);
}

function corners() {
  const row = (y, size) => [0, 1, 2, 3].map((id) => {
    const edge = size / 6;
    const x = 20 + id * (size + 2 * edge + 4);
    return `<rect x="${x}" y="${y}" width="${size + 2 * edge}" height="${size + 2 * edge}" fill="#fff" stroke="#777" stroke-width=".25" stroke-dasharray="1.2 1"/>` +
      marker(id, x + edge, y + edge, size) +
      text(x + size / 2 + edge, y + size + 2 * edge + 5, CORNER[id], 3.6, 'text-anchor="middle"');
  }).join("");
  const steps = [
    "1. Choose one row and cut out its four markers on the dashed lines. Keep the white edge.",
    "2. Stick each one near its corner of the board, flat, and so that no car can cover it.",
    "3. All four must be the right way up, as printed here. The exit is on the right.",
    "4. In the app, open Settings and tap “Match with camera”.",
  ];
  return page(
    text(20, 22, "Corner markers for a bought board", 7, 'font-weight="bold"') +
    steps.map((step, i) => text(20, 33 + i * 6.5, step, 3.9)).join("") +
    text(20, 70, "Large, 3 cm (1.2 in). Best if there is room.", 4.2, 'font-weight="bold"') + row(75, 30) +
    text(20, 138, "Small, 1.8 cm (0.7 in)", 4.2, 'font-weight="bold"') + row(143, 18));
}

const folder = mkdtempSync(join(tmpdir(), "print-"));
function pdf(name, pages) {
  const files = pages.map((svg, i) => {
    const file = join(folder, `${name}-${i}.svg`);
    writeFileSync(file, svg);
    return file;
  });
  const target = fileURLToPath(new URL(`../print/${name}.pdf`, import.meta.url));
  execFileSync("rsvg-convert", ["-f", "pdf", "-o", target, ...files]);
  console.log(`print/${name}.pdf, ${pages.length} page${pages.length > 1 ? "s" : ""}`);
}
pdf("test-board", [board(), paperCars()]);
pdf("corner-markers", [corners()]);
