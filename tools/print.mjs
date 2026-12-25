// Makes the printable PDFs in print/, each in English and in Persian (-fa).
// Needs rsvg-convert (librsvg), and the font Vazirmatn installed for Persian.
// Run: node tools/print.mjs

import { execFileSync } from "node:child_process";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { PRINTED_MARKERS } from "../geometry.js";
import { PALETTE, DEFAULT_CARS } from "../palette.js";
import { FA } from "../fa.js";

// The black and white squares inside markers 0 to 3 of DICT_4X4_50.
const BITS = ["1011010100110010", "0000111110011010", "0011001100101101", "1001100101000110"];

// The language of the paper that is being made.
let persian = false;
const say = (english, own) => (persian ? own : english);

/** A line that starts x mm from the edge: the left one, or the right one in Persian. */
const text = (x, y, words, size = 4, more = "") =>
  `<text x="${persian ? 210 - x : x}" y="${y}" font-size="${size}"${persian ? ' direction="rtl"' : ""} ${more}>${words}</text>`;
/** A line around the middle x, counted from the left on every paper. */
const label = (x, y, words, size) => text(persian ? 210 - x : x, y, words, size, 'text-anchor="middle"');
const page = (body) =>
  `<svg xmlns="http://www.w3.org/2000/svg" width="210mm" height="297mm" viewBox="0 0 210 297" font-family="${say("Helvetica, Arial, sans-serif", "Vazirmatn")}" fill="#111"><rect width="210" height="297" fill="#fff"/>${body}</svg>`;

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
  const words = say("must be exactly 10 cm (3.9 in)", "دقیقاً ۱۰ سانتی‌متر (۳٫۹ اینچ)");
  return `<path d="M${x} ${y}h100" stroke="#111" stroke-width=".4"/>${ticks}` +
    (persian ? text(30, y, words, 3.6) : text(x + 103, y, words, 3.6));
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
    text(30, 17, say("Car puzzle test board", "صفحه‌ی آزمایشی پازل ماشین‌ها"), 7, 'font-weight="bold"') +
    text(30, 24, say("Print this page at 100% (“actual size”), not “fit to page”.",
      "این برگه را با اندازه‌ی ۱۰۰٪ (اندازه‌ی واقعی، Actual size) چاپ کن، نه Fit to page."), 3.8) +
    `<rect x="${left}" y="${top}" width="150" height="150" fill="none" stroke="#8d887e" stroke-width=".7"/>` +
    lines + markers +
    `<path d="M${exit} ${middle - 6}l6 6l-6 6M${exit + 6} ${middle - 6}l6 6l-6 6" fill="none" stroke="#8d887e" stroke-width="1.4"/>` +
    ruler(30, 262) +
    text(30, 272, say("Keep the four corner markers flat, clean and uncovered. The app uses them to find the board.",
      "چهار نشانه‌ی گوشه را صاف و تمیز نگه دار و چیزی رویشان نگذار. برنامه با آن‌ها صفحه را پیدا می‌کند."), 3.6) +
    text(30, 278, say("One square is 2.5 cm (1 in).", "هر خانه ۲٫۵ سانتی‌متر (۱ اینچ) است."), 3.6));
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
      `<rect x="${persian ? 210 - x - wide : x}" y="${y}" width="${wide}" height="21" rx="3" fill="${colour}" stroke="#777" stroke-width=".25" stroke-dasharray="1.2 1"/>` +
      text(x + 1, y + 25, say(name, FA[name]), 3.2, 'fill="#555"');
    x += wide + 8;
    return shape;
  }).join("");
  return page(
    text(20, 22, say("Paper cars", "ماشین‌های کاغذی"), 7, 'font-weight="bold"') +
    text(20, 30, say("Print in colour at 100% and cut them out. Glue them on cardboard to make them easier to move.",
      "رنگی و با اندازه‌ی ۱۰۰٪ چاپ کن و ببُر. اگر روی مقوا بچسبانی، راحت‌تر جابه‌جا می‌شوند."), 3.8) +
    text(20, 36, say("In the app, set the car height to 0 for flat paper cars.",
      "برای ماشین‌های کاغذی تخت، در تنظیمات برنامه «بلندی ماشین» را ۰ بگذار."), 3.8) + shapes);
}

function corners() {
  const names = say(["Top left", "Top right", "Bottom right", "Bottom left"],
    ["بالا چپ", "بالا راست", "پایین راست", "پایین چپ"]);
  const row = (y, size) => [0, 1, 2, 3].map((id) => {
    const edge = size / 6;
    const step = size + 2 * edge + 4;
    const x = (persian ? 190 - 4 * step + 4 : 20) + id * step;
    return `<rect x="${x}" y="${y}" width="${size + 2 * edge}" height="${size + 2 * edge}" fill="#fff" stroke="#777" stroke-width=".25" stroke-dasharray="1.2 1"/>` +
      marker(id, x + edge, y + edge, size) +
      label(x + size / 2 + edge, y + size + 2 * edge + 5, names[id], 3.6);
  }).join("");
  const steps = say([
    "1. Choose one row and cut out its four markers on the dashed lines. Keep the white edge.",
    "2. Stick each one near its corner of the board, flat, and so that no car can cover it.",
    "3. All four must be the right way up, as printed here. The exit is on the right.",
    "4. In the app, open Settings and tap “Match printed markers”.",
  ], [
    "۱. یکی از دو ردیف را انتخاب کن و چهار نشانه‌اش را از روی خط‌چین ببُر. لبه‌ی سفید را نگه دار.",
    "۲. هرکدام را صاف، نزدیک گوشه‌ی خودش روی صفحه بچسبان؛ جایی که هیچ ماشینی رویش نرود.",
    "۳. هر چهار نشانه باید درست مثل همین برگه قرار بگیرند، نه کج یا وارونه. خروجی سمت راست است.",
    "۴. در برنامه، «تنظیمات» را باز کن و «تنظیم با نشانه‌های چاپی» را بزن.",
  ]);
  return page(
    text(20, 22, say("Corner markers for a bought board", "نشانه‌های گوشه برای صفحه‌ی آماده"), 7, 'font-weight="bold"') +
    steps.map((step, i) => text(20, 33 + i * 6.5, step, 3.9)).join("") +
    text(20, 70, say("Large, 3 cm (1.2 in). Best if there is room.", "بزرگ، ۳ سانتی‌متر (۱٫۲ اینچ). اگر جا هست، این بهتر است."), 4.2, 'font-weight="bold"') + row(75, 30) +
    text(20, 138, say("Small, 1.8 cm (0.7 in)", "کوچک، ۱٫۸ سانتی‌متر (۰٫۷ اینچ)"), 4.2, 'font-weight="bold"') + row(143, 18));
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
for (const ending of ["", "-fa"]) {
  persian = ending !== "";
  pdf(`test-board${ending}`, [board(), paperCars()]);
  pdf(`corner-markers${ending}`, [corners()]);
}
