// A row with a name, a value, and buttons for less and more.

import { changeShape } from "./grid.js";
import { t, digits } from "./i18n.js";

/**
 * Fills a .stepper. `text()` is what it shows now, `change(by)` gets -1 or 1.
 * Returns a function that shows the value again.
 */
export function createStepper(row, { name, text, change }) {
  row.insertAdjacentHTML("beforeend", `
    <button type="button" data-by="-1" aria-label="${t("Less: {name}", { name })}">−</button>
    <output></output>
    <button type="button" data-by="1" aria-label="${t("More: {name}", { name })}">+</button>`);
  const output = row.querySelector("output");
  const show = () => { output.textContent = text(); };
  const by = (event) => Number(event.target.closest("button")?.dataset.by);

  // Holding a button keeps changing the number.
  let timer = 0;
  row.addEventListener("pointerdown", (event) => {
    const step = by(event);
    if (!step) return;
    const again = () => {
      change(step);
      timer = setTimeout(again, 90);
    };
    timer = setTimeout(again, 450);
  });
  for (const type of ["pointerup", "pointerleave", "pointercancel"]) {
    row.addEventListener(type, () => clearTimeout(timer));
  }
  row.addEventListener("click", (event) => {
    if (by(event)) change(by(event));
  });
  show();
  return show;
}

/**
 * Fills `element` with a stepper for the rows and one for the columns of a
 * board. `shape()` is the size now, `change(shape)` gets the new one. Returns a
 * function that shows the numbers again.
 */
export function createSizeSteppers(element, { shape, change }) {
  element.innerHTML = `
    <div class="stepper" data-key="rows"><span>${t("Rows")}</span></div>
    <div class="stepper" data-key="cols"><span>${t("Columns")}</span></div>`;
  const shows = [...element.children].map((row) => {
    const { key } = row.dataset;
    return createStepper(row, {
      name: row.textContent, text: () => digits(shape()[key]),
      change: (by) => change(changeShape(shape(), key, by)),
    });
  });
  return () => shows.forEach((show) => show());
}
