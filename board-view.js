// Draws the board and turns touches into actions.
//
// Cars are positioned with CSS transforms only, so moving them stays smooth.
// Percentages in a transform refer to the car's own size, which is why a
// column is divided by the car's length below.

import { STANDARD, sameShape } from "./grid.js";
import { carBetween, freeRange, directionOf } from "./game.js";
import { colourOf, nameOf } from "./palette.js";
import { carArt } from "./car-art.js";
import { t } from "./i18n.js";

const ARROW =
  '<svg viewBox="0 0 100 100" aria-hidden="true"><path d="M14 50h58M50 24l26 26-26 26" ' +
  'fill="none" stroke="currentColor" stroke-width="13" stroke-linecap="round" stroke-linejoin="round"/></svg>';
const TURN = { right: 0, down: 90, left: 180, up: 270 };

/**
 * handlers: {
 *   colour()            id of the car being placed
 *   onPlace(car)        a car was drawn
 *   onRemove(id)        a car was tapped while editing
 *   onMove({id,delta})  a car was slid while playing
 *   onShort()           only one cell was drawn
 *   onExit(row)         somebody tapped next to a row while editing
 * }
 */
export function createBoard(root, handlers) {
  root.innerHTML = `
    <div class="lot">
      <div class="bays"></div>
      <div class="cars"></div>
      <div class="exit" aria-hidden="true"><i></i><i></i><i></i></div>
    </div>
    <p class="bubble" aria-hidden="true" hidden></p>`;
  const lot = root.querySelector(".lot");
  const bays = root.querySelector(".bays");
  const layer = root.querySelector(".cars");
  const bubble = root.querySelector(".bubble");
  const elements = new Map();
  let bubbleTimer = 0;

  let mode = "watch"; // "edit", "play" or "watch"
  let cars = [];
  let anchor = null; // first cell of a car being placed with two taps
  let gesture = null;

  let size = null; // { rows, cols, exit }
  const bayAt = (row, col) => bays.children[row * size.cols + col];

  /** How many squares there are, and which row has the exit. */
  function setShape(next) {
    if (size && sameShape(size, next)) return;
    const { rows, cols, exit } = next;
    const other = rows !== size?.rows || cols !== size?.cols;
    size = { rows, cols, exit };
    root.style.setProperty("--rows", rows);
    root.style.setProperty("--cols", cols);
    root.style.setProperty("--exit", exit);
    if (!other) return;
    hush();
    bays.replaceChildren(...Array.from({ length: rows * cols }, () => {
      const bay = document.createElement("button");
      bay.type = "button";
      bay.className = "bay";
      bay.tabIndex = -1;
      return bay;
    }));
    setCars([], { animate: false }); // their sizes are parts of the board
  }

  // ---------------------------------------------------------------- drawing

  function place(element, car, shift = 0) {
    const col = car.col + (car.horizontal ? shift : 0);
    const row = car.row + (car.horizontal ? 0 : shift);
    const x = car.horizontal ? col / car.len : col;
    const y = car.horizontal ? row : row / car.len;
    element.style.transform = `translate3d(${x * 100}%, ${y * 100}%, 0)`;
  }

  function fit(element, car) {
    element.style.width = `${((car.horizontal ? car.len : 1) / size.cols) * 100}%`;
    element.style.height = `${((car.horizontal ? 1 : car.len) / size.rows) * 100}%`;
  }

  function setCars(next, { animate = true } = {}) {
    const keep = new Set(next.map((car) => car.id));
    for (const [id, { element }] of elements) {
      if (!keep.has(id)) {
        element.remove();
        elements.delete(id);
      }
    }
    for (const car of next) {
      let entry = elements.get(car.id);
      const old = entry?.car;
      if (entry && (old.len !== car.len || old.horizontal !== car.horizontal)) {
        entry.element.remove();
        entry = undefined;
      }
      if (!entry) {
        const element = document.createElement("div");
        element.className = "car";
        element.dataset.id = car.id;
        element.setAttribute("role", "button");
        element.innerHTML = carArt(colourOf(car.id), car.len, car.horizontal);
        fit(element, car);
        place(element, car);
        layer.append(element);
        entry = { element, car };
        elements.set(car.id, entry);
      } else {
        const distance = Math.abs(old.col - car.col) + Math.abs(old.row - car.row);
        entry.element.style.transitionDuration = animate ? `${160 + distance * 90}ms` : "0ms";
        entry.element.classList.remove("gone");
        place(entry.element, car);
        entry.car = car;
      }
      entry.element.setAttribute("aria-label", describe(car));
      entry.element.tabIndex = mode === "watch" ? -1 : 0;
    }
    cars = next;
    describeBays();
  }

  function describe(car) {
    const where = { car: nameOf(car), row: car.row + 1, column: car.col + 1 };
    return mode === "edit" ? t("{car}, row {row}, column {column}, press to remove", where)
      : t("{car}, row {row}, column {column}", where);
  }

  function describeBays() {
    for (let row = 0; row < size.rows; row++) {
      for (let col = 0; col < size.cols; col++) {
        const id = carAt(row, col);
        const bay = bayAt(row, col);
        const where = { row: row + 1, column: col + 1 };
        bay.setAttribute("aria-label", id ? t("Row {row}, column {column}, taken", where)
          : t("Row {row}, column {column}, empty", where));
        bay.disabled = mode !== "edit";
      }
    }
    if (mode === "edit" && bays.children.length && !bays.querySelector('[tabindex="0"]')) bayAt(0, 0).tabIndex = 0;
  }

  function carAt(row, col) {
    return cars.find((car) => car.horizontal
      ? row === car.row && col >= car.col && col < car.col + car.len
      : col === car.col && row >= car.row && row < car.row + car.len)?.id;
  }

  function setMode(next) {
    if (next === mode && lot.dataset.mode) return;
    mode = next;
    lot.dataset.mode = next;
    cancelGesture();
    setCars(cars, { animate: false });
  }

  /** marks: { glow: id, target: {car, delta}, wrong: [[row, col], ...] } */
  function setMarks({ glow = null, target = null, wrong = [] } = {}) {
    for (const [id, { element }] of elements) element.classList.toggle("glow", id === glow);
    lot.classList.toggle("has-glow", glow !== null);
    for (const bay of bays.children) bay.classList.remove("wrong");
    for (const [row, col] of wrong) bayAt(row, col).classList.add("wrong");
    layer.querySelector(".ghost")?.remove();
    if (target) {
      const ghost = document.createElement("div");
      ghost.className = "ghost";
      const direction = directionOf(target.car, target.delta);
      ghost.innerHTML = `<span style="transform:rotate(${TURN[direction]}deg)">${ARROW}</span>`;
      fit(ghost, target.car);
      place(ghost, target.car, target.delta);
      layer.append(ghost);
    }
  }

  // ----------------------------------------------------------------- talking

  /**
   * A car opens its eyes and says something in a bubble. It goes away after a
   * while, or with `stay` when the next one comes or hush() is called.
   */
  function say(id, text, { stay = false } = {}) {
    hush();
    const entry = elements.get(id);
    if (!entry) return;
    entry.element.classList.add("talks");
    bubble.textContent = text;
    bubble.hidden = false;

    const { car } = entry;
    const cell = bays.clientWidth / size.cols;
    const [left, top] = [bays.offsetLeft + lot.offsetLeft, bays.offsetTop + lot.offsetTop];
    const [wide, tall] = car.horizontal ? [car.len, 1] : [1, car.len];
    // Above the car, or below it when there is no room.
    const under = car.row * cell < bubble.offsetHeight + 6;
    const x = left + (car.col + wide / 2) * cell;
    const y = top + (car.row + (under ? tall : 0)) * cell;
    const half = bubble.offsetWidth / 2;
    const middle = Math.max(half + 2, Math.min(root.clientWidth - half - 2, x));
    bubble.classList.toggle("under", under);
    bubble.style.setProperty("--tip", `${Math.max(-half + 18, Math.min(half - 18, x - middle))}px`);
    bubble.style.left = `${middle}px`;
    bubble.style.top = `${y}px`;
    if (!stay) bubbleTimer = setTimeout(hush, 1600 + text.length * 65);
  }

  function hush() {
    clearTimeout(bubbleTimer);
    bubble.hidden = true;
    for (const { element } of elements.values()) element.classList.remove("talks");
  }
  addEventListener("resize", hush);

  /** The escaping car leaves through the exit. */
  function driveOut(id) {
    const entry = elements.get(id);
    if (!entry) return;
    entry.element.style.transitionDuration = "900ms";
    place(entry.element, entry.car, 4);
    entry.element.classList.add("gone");
  }

  // --------------------------------------------------------------- touching

  function cellFrom(event) {
    const box = bays.getBoundingClientRect();
    const col = Math.floor(((event.clientX - box.left) / box.width) * size.cols);
    const row = Math.floor(((event.clientY - box.top) / box.height) * size.rows);
    const inside = row >= 0 && row < size.rows && col >= 0 && col < size.cols;
    return inside ? [row, col] : null;
  }

  function showPreview(car, cell) {
    let preview = layer.querySelector(".preview");
    if (!car && !cell) {
      preview?.remove();
      return;
    }
    if (!preview) {
      preview = document.createElement("div");
      preview.className = "preview";
      layer.append(preview);
    }
    const drawn = car ?? { row: cell[0], col: cell[1], len: 1, horizontal: true };
    preview.style.setProperty("--c", colourOf(handlers.colour()));
    fit(preview, drawn);
    place(preview, drawn);
  }

  function cancelGesture() {
    if (gesture?.slide) place(gesture.element, gesture.car);
    gesture?.element?.classList.remove("held");
    gesture = null;
    anchor = null;
    showPreview(null, null);
  }

  // The straight line from the first cell towards the finger, at most 3 long,
  // cut short where another car is in the way.
  function drawTowards(from, [row, col]) {
    const dRow = row - from[0];
    const dCol = col - from[1];
    const across = Math.abs(dCol) >= Math.abs(dRow);
    const wanted = Math.min(2, Math.abs(across ? dCol : dRow));
    const step = Math.sign(across ? dCol : dRow);
    for (let far = wanted; far > 0; far--) {
      const to = across ? [from[0], from[1] + step * far] : [from[0] + step * far, from[1]];
      const car = carBetween(handlers.colour(), from, to, withoutCurrent());
      if (car) return car;
    }
    return null;
  }

  // Drawing with a colour that is already on the board moves that car.
  const withoutCurrent = () => cars.filter((car) => car.id !== handlers.colour());

  lot.addEventListener("pointerdown", (event) => {
    if (mode === "watch" || gesture || event.button > 0) return;
    const cell = cellFrom(event);
    if (!cell) {
      const box = bays.getBoundingClientRect();
      const row = Math.floor(((event.clientY - box.top) / box.height) * size.rows);
      if (mode === "edit" && event.clientX > box.right && row >= 0 && row < size.rows) handlers.onExit?.(row);
      return;
    }
    const id = carAt(...cell);

    if (mode === "edit") {
      gesture = id
        ? { pointer: event.pointerId, tap: id }
        : { pointer: event.pointerId, from: cell, car: null };
      if (!id) showPreview(null, cell);
    } else if (id) {
      const { element, car } = elements.get(id);
      const box = bays.getBoundingClientRect();
      gesture = {
        pointer: event.pointerId, slide: true, element, car, shift: 0,
        range: freeRange(cars, id, size),
        origin: car.horizontal ? event.clientX : event.clientY,
        cell: car.horizontal ? box.width / size.cols : box.height / size.rows,
      };
      element.style.transitionDuration = "0ms";
      element.classList.add("held");
    }
    if (gesture) {
      try {
        lot.setPointerCapture(event.pointerId);
      } catch {
        // Capture only helps when the finger leaves the board.
      }
    }
  });

  lot.addEventListener("pointermove", (event) => {
    if (!gesture || event.pointerId !== gesture.pointer) return;
    if (gesture.slide) {
      const at = gesture.car.horizontal ? event.clientX : event.clientY;
      const { min, max } = gesture.range;
      gesture.shift = Math.max(min, Math.min(max, (at - gesture.origin) / gesture.cell));
      place(gesture.element, gesture.car, gesture.shift);
    } else if (gesture.from) {
      const cell = cellFrom(event);
      if (!cell) return;
      gesture.car = drawTowards(gesture.from, cell);
      showPreview(gesture.car, gesture.from);
    }
  });

  lot.addEventListener("pointerup", (event) => {
    if (!gesture || event.pointerId !== gesture.pointer) return;
    const done = gesture;
    gesture = null;

    if (done.slide) {
      done.element.classList.remove("held");
      done.element.style.transitionDuration = "120ms";
      const delta = Math.round(done.shift);
      if (delta === 0) place(done.element, done.car);
      else handlers.onMove({ id: done.car.id, delta });
      return;
    }
    if (done.tap) {
      const cell = cellFrom(event);
      if (cell && carAt(...cell) === done.tap) {
        cancelGesture();
        handlers.onRemove(done.tap);
      }
      return;
    }
    if (done.car) finishCar(done.car);
    else tapCell(done.from);
  });

  lot.addEventListener("pointercancel", cancelGesture);

  // Without this, the browser may read a quick drag as the start of a scroll
  // and swallow the next tap, for example on "Solve it".
  lot.addEventListener("touchstart", (event) => {
    if (mode !== "watch") event.preventDefault();
  }, { passive: false });

  function finishCar(car) {
    anchor = null;
    showPreview(null, null);
    handlers.onPlace(car);
  }

  // Two taps also work: one on each end of the car.
  function tapCell(cell) {
    if (anchor) {
      const car = carBetween(handlers.colour(), anchor, cell, withoutCurrent());
      if (car) {
        finishCar(car);
        return;
      }
    }
    anchor = cell;
    showPreview(null, cell);
    handlers.onShort();
  }

  // --------------------------------------------------------------- keyboard

  const ARROWS = {
    ArrowLeft: [0, -1], ArrowRight: [0, 1], ArrowUp: [-1, 0], ArrowDown: [1, 0],
  };

  bays.addEventListener("click", (event) => {
    if (mode !== "edit" || event.detail !== 0) return; // pointers are handled above
    const index = [...bays.children].indexOf(event.target);
    if (index < 0) return;
    const cell = [Math.floor(index / size.cols), index % size.cols];
    const id = carAt(...cell);
    if (id) handlers.onRemove(id);
    else tapCell(cell);
  });

  bays.addEventListener("keydown", (event) => {
    const step = ARROWS[event.key];
    const index = [...bays.children].indexOf(event.target);
    if (!step || index < 0) return;
    event.preventDefault();
    const row = Math.max(0, Math.min(size.rows - 1, Math.floor(index / size.cols) + step[0]));
    const col = Math.max(0, Math.min(size.cols - 1, (index % size.cols) + step[1]));
    event.target.tabIndex = -1;
    bayAt(row, col).tabIndex = 0;
    bayAt(row, col).focus();
  });

  layer.addEventListener("keydown", (event) => {
    const entry = elements.get(event.target.dataset?.id);
    if (!entry) return;
    if (mode === "edit" && ["Enter", " ", "Delete", "Backspace"].includes(event.key)) {
      event.preventDefault();
      handlers.onRemove(entry.car.id);
    }
    const step = ARROWS[event.key];
    if (mode === "play" && step) {
      event.preventDefault();
      const delta = entry.car.horizontal ? step[1] : step[0];
      const { min, max } = freeRange(cars, entry.car.id, size);
      if (delta !== 0 && delta >= min && delta <= max) {
        handlers.onMove({ id: entry.car.id, delta });
      }
    }
  });

  /** Shows a canvas under the squares, or nothing with null. */
  function setPhoto(canvas) {
    lot.querySelector(".shot")?.remove();
    lot.classList.toggle("has-photo", canvas !== null);
    if (canvas) {
      canvas.classList.add("shot");
      lot.prepend(canvas);
    }
  }

  setShape(STANDARD);
  setMode("watch");
  return { setShape, setCars, setMode, setMarks, setPhoto, driveOut, say, hush, cancel: cancelGesture };
}
