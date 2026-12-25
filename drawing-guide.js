// "Draw your own board": shows how to make a board with a pen, or how to mark
// the corners of a board you already have. Opens as a dialog.

import { t } from "./i18n.js";

const INK = "#26324a";

const line = (x1, y1, x2, y2) => `M${x1} ${y1}L${x2} ${y2}`;
const grid = (x, y, cell) => [0, 1, 2, 3, 4, 5, 6].map((i) =>
  line(x + i * cell, y, x + i * cell, y + 6 * cell) + line(x, y + i * cell, x + 6 * cell, y + i * cell)).join("");
const arrow = (x, y) => `<path d="${line(x, y, x + 15, y)}M${x + 9} ${y - 6}l7 6l-7 6" stroke="#d8362f" stroke-width="3.5"/>`;
const car = (x, y, w, h, colour) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="4" fill="${colour}" stroke="none"/>`;
/** A car cut out of white paper, with a pen line around the edge. */
const piece = (x, y, w, h) => `
  <rect x="${x - 0.5}" y="${y - 0.5}" width="${w + 2.5}" height="${h + 3}" fill="#b9bfca" stroke="none"/>
  <rect x="${x}" y="${y}" width="${w}" height="${h}" fill="#fff" stroke="none"/>
  <rect x="${x + 2.5}" y="${y + 2.5}" width="${w - 5}" height="${h - 5}" fill="none" stroke-width="3"/>`;

const DOTS = [[[0, 0]], [[-5, 0], [5, 0]], [[-5, 4.5], [5, 4.5], [0, -5]], [[-5, -5], [5, -5], [5, 5], [-5, 5]]];
/** A square with dots, `n` from 1 to 4, around a middle. */
const dice = (n, x, y, paper = false) => `
  ${paper ? `<rect x="${x - 17}" y="${y - 17}" width="34" height="34" fill="#fff" stroke="none" transform="rotate(${[-6, 5, -4, 7][n - 1]} ${x} ${y})"/>` : ""}
  <rect x="${x - 12}" y="${y - 12}" width="24" height="24" fill="none" stroke-width="3"/>
  ${DOTS[n - 1].map(([u, v]) => `<circle cx="${x + u}" cy="${y + v}" r="2.6" fill="${INK}" stroke="none"/>`).join("")}`;

const picture = (label, content, back) => `
  <svg viewBox="0 0 220 200" role="img" aria-label="${label}" fill="none" stroke="${INK}" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
    <rect width="220" height="200" rx="14" fill="${back}" stroke="none"/>${content}
  </svg>`;

const SHEET = '<rect x="20" y="8" width="180" height="184" fill="#fff" stroke="none"/>';
const DRAWN = picture(t("A sheet of paper with a grid of 6 by 6 squares, an arrow at the third row on the right, and white paper cars with a line around the edge"),
  `${SHEET}<path d="${grid(41, 27, 22)}"/>${arrow(178, 82)}
   ${piece(43, 73, 40, 18)}${piece(87, 29, 18, 62)}${piece(43, 139, 62, 18)}${piece(131, 95, 18, 40)}`, "#b98a5e");
const CORNERS = picture(t("A board with a small paper at every corner: 1 dot at the top left, then 2, 3 and 4 clockwise"),
  `<rect x="44" y="34" width="132" height="132" rx="6" fill="#e6d3b1" stroke="none"/>
   <path d="${grid(50, 40, 20)}" stroke="#c4ab80" stroke-width="1.5"/>${car(52, 82, 36, 16, "#e5322d")}${car(92, 42, 16, 56, "#1f8f4a")}
   ${dice(1, 26, 20, true)}${dice(2, 194, 20, true)}${dice(3, 194, 180, true)}${dice(4, 26, 180, true)}${arrow(179, 90)}`, "#8d6a48");

export function createDrawingGuide({ camera = null } = {}) {
  const dialog = document.createElement("dialog");
  dialog.className = "guide";
  dialog.setAttribute("aria-label", t("Make a board with paper and a pen"));
  dialog.innerHTML = `
    <div class="pages">
      <h2>${t("Draw a board")}</h2>
      ${DRAWN}
      <ol>
        <li>${t("Draw 6 × 6 squares with a felt pen. 2 cm (0.8 in) each is good: that's 4 boxes on squared paper. Other sizes work too, from 4 to 9 squares each way, for example 7 rows of 6.")}</li>
        <li>${t("Draw an arrow on the right, next to a row in the middle. That's the exit.")}</li>
        <li>${t("Cut out the cars, 2 or 3 squares long and a bit narrower than a square. Draw a line around the edge of each one. You don't need colours.")}</li>
        <li>${t("Lay them on the grid. The car in the row with the arrow is the red car. It has to get out.")}</li>
      </ol>
      <p>${t("The app counts the squares and looks for the arrow. Without an arrow, hold the phone so that the exit is on the right. It also finds the cars by itself and gives them colours on the screen. Toy cars or bricks work too.")}</p>
      <h2>${t("Or use a board you have")}</h2>
      ${CORNERS}
      <ol>
        <li>${t("Take four small papers, at least 3 cm (1.2 in) wide. Draw a thick square on each, with 1, 2, 3 and 4 dots in it.")}</li>
        <li>${t("Put them around the board like this. The paper with 1 dot goes at the top left, with the exit on the right.")}</li>
      </ol>
      <p>${t("The first time, the app may ask you to show where the corners are. After that it finds the board by itself, as long as the papers stay where they are.")}</p>
    </div>
    <div class="actions">
      <button type="button" data-do="close">${t("Close")}</button>
      ${camera ? `<button type="button" data-do="camera" class="main">${t("Use the camera")}</button>` : ""}
    </div>`;
  document.body.append(dialog);
  dialog.addEventListener("click", (event) => {
    const action = event.target.closest("button")?.dataset.do;
    if (!action) return;
    dialog.close();
    if (action === "camera") camera();
  });
  return {
    open() {
      dialog.showModal();
      dialog.querySelector(".pages").scrollTop = 0;
    },
  };
}
