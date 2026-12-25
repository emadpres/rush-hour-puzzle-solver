// t("Match printed markers"): one photo of the empty board, then the person drags
// four handles onto the corners of the grid. From that the app works out
// where the markers are, so it can use any board.

import { createScanner } from "./scanner.js";
import { createCornerEditor } from "./corner-editor.js";
import { PRINTED_MARKERS, measureMarkers } from "./geometry.js";
import { STANDARD } from "./grid.js";
import { t } from "./i18n.js";

/** `shape()` is a first guess of its size. done(markers, shape) at the end. */
export function createMatcher({ shape, done }) {
  const dialog = document.createElement("dialog");
  dialog.className = "match";
  dialog.setAttribute("aria-label", t("Match printed markers"));
  dialog.innerHTML = `
    <div class="view"></div>
    <div class="sheet">
      <p class="say" role="status"></p>
      <p class="note"></p>
      <div class="sizes"></div>
      <div class="actions">
        <button type="button" data-do="cancel">${t("Cancel")}</button>
        <button type="button" data-do="main" class="main"></button>
      </div>
    </div>`;
  document.body.append(dialog);
  const view = dialog.querySelector(".view");
  const say = dialog.querySelector(".say");
  const note = dialog.querySelector(".note");
  const main = dialog.querySelector('[data-do="main"]');
  const sizes = dialog.querySelector(".sizes");

  let scanner = null;
  let photo = null; // { markers, grid(), shape() } in photo pixels

  function show(text, small, label, off) {
    say.textContent = text;
    note.textContent = small;
    main.textContent = label;
    main.disabled = off;
  }

  function scan() {
    photo = null;
    sizes.innerHTML = "";
    scanner = createScanner(view, {
      markers: () => PRINTED_MARKERS,
      shape: () => STANDARD,
      guide: () => ({ strict: true }),
      height: () => 0,
      onAdvice: ({ text, canTake }) =>
        show(text, t("Take all cars off the board and hold the phone straight above it."), t("Take it now"), !canTake),
      onPhoto: adjust,
      onProblem: (text) => show(text, "", t("Try again"), false),
    });
    scanner.start();
  }

  // ------------------------------------------------------- the four handles

  function adjust({ picture, view: seen }) {
    scanner = null;
    const { width, height } = picture;
    const pixels = ([x, y]) => [x * width, y * height];
    const markers = Object.fromEntries(Object.entries(seen.found).map(([id, c]) => [id, c.map(pixels)]));
    const editor = createCornerEditor(view, {
      picture, grid: seen.grid, shape: shape(), steppers: sizes, onChange: (ok) => { main.disabled = !ok; },
    });
    photo = { markers, grid: () => editor.grid().map(pixels), shape: editor.shape };
    show(t("Drag the four dots onto the corners of the grid."),
      t("The yellow lines should lie exactly on the squares of your board."), t("Save"), false);
  }

  // ---------------------------------------------------------------- buttons

  function close() {
    scanner?.stop();
    scanner = null;
    dialog.close();
  }

  dialog.querySelector('[data-do="cancel"]').addEventListener("click", close);
  dialog.addEventListener("cancel", () => scanner?.stop());
  main.addEventListener("click", () => {
    if (photo) {
      const markers = measureMarkers(photo.grid(), photo.markers, photo.shape());
      if (!markers) return;
      close();
      done(markers, photo.shape());
    } else if (scanner?.isOn()) {
      scanner.take();
    } else {
      scan();
    }
  });
  document.addEventListener("visibilitychange", () => {
    if (!dialog.open || !scanner) return;
    if (document.hidden) scanner.stop();
    else scanner.start();
  });

  return {
    open() {
      dialog.showModal();
      scan();
    },
  };
}
