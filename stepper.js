// A row with a name, a value, and buttons for less and more.

/**
 * Fills a .stepper. `text()` is what it shows now, `change(by)` gets -1 or 1.
 * Returns a function that shows the value again.
 */
export function createStepper(row, { name, text, change }) {
  row.insertAdjacentHTML("beforeend", `
    <button type="button" data-by="-1" aria-label="Less: ${name}">−</button>
    <output></output>
    <button type="button" data-by="1" aria-label="More: ${name}">+</button>`);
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
