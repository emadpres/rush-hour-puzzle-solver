// The Settings tab: offline status and "Reload everything", the cars you own,
// how to play, and what has been played.

import { PALETTE } from "./palette.js";
import { carArt } from "./car-art.js";
import { ESCAPING } from "./grid.js";
import { LEVELS } from "./generator.js";
import { onHistory, clearHistory } from "./history.js";
import { timeText } from "./player.js";
import { createMatcher } from "./matcher.js";
import { createMagicView } from "./magic-view.js";
import { createDrawingGuide } from "./drawing-guide.js";
import { load } from "./store.js";

const TITLES = {
  checking: "Checking the saved files",
  downloading: "Saving the app on this phone",
  ready: "Ready offline",
  update: "Ready offline, and a new version is out",
  incomplete: "Not ready offline yet",
  unavailable: "Online only",
};
const EXPLAIN = {
  checking: "",
  downloading: "Stay online until this is finished.",
  ready: "Every file is saved and checked. You can switch off the internet.",
  update: "This version keeps working. Tap Reload everything to get the new one.",
  incomplete: "Some files are missing. Connect to the internet and tap Reload everything.",
};

export function createSettingsTab(root, settings, offline) {
  root.classList.add("settings");
  root.innerHTML = `
    <div class="sheet">
      <div class="group">
        <div class="status" data-state="checking"><i></i><span></span></div>
        <p class="quiet" data-part="explain"></p>
        <progress max="1" value="0" hidden></progress>
        <button type="button" class="wide main" data-part="reload">Reload everything</button>
        <p class="message" role="status" data-part="message" hidden></p>
        <p class="quiet" data-part="version"></p>
        <p class="quiet" data-part="iphone" hidden>On iPhone: tap Share, then Add to Home Screen. Open the app once from its new icon while you are online, because the icon keeps its own copy of the files.</p>
      </div>
      <div class="group">
        <h2>Magic window</h2>
        <p class="quiet">An early test. See a 3D puzzle on your own table, and check how fast this phone is. You don't need the board.</p>
        <button type="button" class="wide" data-part="magic">Try the magic window</button>
      </div>
      <div class="group">
        <h2>My cars</h2>
        <p class="quiet">New puzzles use only these. Tap one to change it: car, truck or not there.</p>
        <div class="garage"></div>
        <p class="quiet" data-part="count"></p>
      </div>
      <div class="group">
        <h2>My board</h2>
        <p class="quiet">A sheet of paper and a pen are enough. The app also finds the corners of a board you already have.</p>
        <button type="button" class="wide" data-part="draw">Make one with paper and a pen</button>
        <p class="quiet">With a printer, print the <a href="print/test-board.pdf" target="_blank" rel="noopener">test board</a>, or <a href="print/corner-markers.pdf" target="_blank" rel="noopener">corner markers</a> for your own board. You can also <a href="screen-board.html" target="_blank" rel="noopener">show a board</a> on a laptop or tablet.</p>
        <div class="stepper" data-key="cellCm"><span>One square</span></div>
        <div class="stepper" data-key="carHeightCm"><span>Car height</span></div>
        <p class="quiet" data-part="limit"></p>
        <button type="button" class="wide" data-part="match">Match printed markers</button>
        <p class="quiet" data-part="matched"></p>
        <div class="more"><button type="button" data-part="printed" hidden>Use the printed board again</button></div>
        <p class="quiet" data-part="speed"></p>
      </div>
      <div class="group">
        <h2>Playing</h2>
        <label class="switch">Allow Show everything
          <input type="checkbox" id="show-everything">
        </label>
        <p class="quiet">Turn this off if the whole solution is too tempting. Hints still work.</p>
      </div>
      <div class="group">
        <h2>Played so far</h2>
        <p class="quiet" data-part="none">Finished puzzles from New puzzle appear here.</p>
        <table hidden>
          <thead><tr><th>Level</th><th>Puzzles</th><th>Hints each</th><th>Time each</th></tr></thead>
          <tbody></tbody>
        </table>
        <div class="more"><button type="button" data-part="forget" hidden>Clear this list</button></div>
      </div>
    </div>`;
  const part = (name) => root.querySelector(`[data-part="${name}"]`);
  const status = root.querySelector(".status");
  const progress = root.querySelector("progress");

  const box = root.querySelector("#show-everything");
  box.checked = settings.get().showEverything;
  box.addEventListener("change", () => settings.set({ showEverything: box.checked }));

  // ---------------------------------------------------------------- my cars

  const garage = root.querySelector(".garage");
  function showCars() {
    const owned = new Map(settings.get().cars.map((car) => [car.id, car.len]));
    garage.innerHTML = PALETTE.map(({ id, name, colour }) => {
      const len = owned.get(id);
      const kind = len === 3 ? "Truck" : len === 2 ? "Car" : "Not there";
      return `
        <button type="button" data-id="${id}" class="${len ? "" : "gone"}"
          ${id === ESCAPING ? "disabled" : ""} aria-label="${name}: ${kind}">
          ${carArt(colour, len ?? 2, true)}<span>${kind}</span>
        </button>`;
    }).join("");
    const lengths = [...owned.values()];
    const trucks = lengths.filter((len) => len === 3).length;
    part("count").textContent = `${lengths.length - trucks} cars and ${trucks} trucks`;
  }
  garage.addEventListener("click", (event) => {
    const id = event.target.closest("button")?.dataset.id;
    if (!id || id === ESCAPING) return;
    const cars = settings.get().cars;
    const len = cars.find((car) => car.id === id)?.len;
    const others = cars.filter((car) => car.id !== id);
    settings.set({
      cars: len === 2 ? [...others, { id, len: 3 }] : len === 3 ? others : [...cars, { id, len: 2 }],
    });
    showCars();
    garage.querySelector(`[data-id="${id}"]`).focus({ preventScroll: true });
  });
  showCars();

  // --------------------------------------------------------------- my board

  const SIZES = {
    cellCm: { least: 1.5, most: 8, step: 0.1, name: "square" },
    carHeightCm: { least: 0, most: 5, step: 0.1, name: "car height" },
  };
  const inches = (cm) => `${(cm / 2.54).toFixed(1)} in`;
  for (const row of root.querySelectorAll(".stepper")) {
    const { key } = row.dataset;
    const { least, most, step, name } = SIZES[key];
    row.insertAdjacentHTML("beforeend", `
      <button type="button" data-by="-1" aria-label="Smaller ${name}">−</button>
      <output></output>
      <button type="button" data-by="1" aria-label="Larger ${name}">+</button>`);
    const change = (by) => {
      const value = settings.get().board[key] + by * step;
      const rounded = Math.round(Math.max(least, Math.min(most, value)) * 10) / 10;
      settings.set({ board: { ...settings.get().board, [key]: rounded } });
      showBoard();
    };
    // Holding a button keeps changing the number.
    let timer = 0;
    const stop = () => clearTimeout(timer);
    row.addEventListener("pointerdown", (event) => {
      const by = Number(event.target.closest("button")?.dataset.by);
      if (!by) return;
      const again = () => {
        change(by);
        timer = setTimeout(again, 90);
      };
      timer = setTimeout(again, 450);
    });
    for (const type of ["pointerup", "pointerleave", "pointercancel"]) row.addEventListener(type, stop);
    row.addEventListener("click", (event) => {
      const by = Number(event.target.closest("button")?.dataset.by);
      if (by) change(by);
    });
  }
  const matcher = createMatcher({
    done(markers) {
      settings.set({ board: { ...settings.get().board, markers } });
      showBoard();
    },
  });
  part("match").addEventListener("click", () => matcher.open());
  let guide = null;
  part("draw").addEventListener("click", () => {
    guide ??= createDrawingGuide();
    guide.open();
  });
  let magic = null;
  part("magic").addEventListener("click", () => {
    magic ??= createMagicView();
    magic.open();
  });
  part("printed").addEventListener("click", () => {
    settings.set({ board: { ...settings.get().board, markers: null } });
    showBoard();
  });
  function showBoard() {
    const { board } = settings.get();
    for (const row of root.querySelectorAll(".stepper")) {
      const cm = board[row.dataset.key];
      row.querySelector("output").textContent = `${cm.toFixed(1)} cm (${inches(cm)})`;
    }
    const height = board.carHeightCm / board.cellCm;
    part("limit").textContent = height > 0.8
      ? "These cars are tall for their squares, so the camera may misread them. Hold the phone straight above the board."
      : height > 0.45 ? "With cars this tall, hold the phone almost straight above the board." : "";
    part("limit").hidden = !part("limit").textContent;
    part("matched").textContent = board.markers
      ? "The app knows where the markers are on your own board."
      : "Set up for the printed board. Match once if you use another one.";
    part("printed").hidden = !board.markers;
  }
  showBoard();

  function showSpeed() {
    const speed = load("scanSpeed", null);
    part("speed").hidden = !speed;
    if (speed) part("speed").textContent = `Last scan: ${speed.perSecond} looks a second, ${speed.ms} ms each.`;
  }

  // ---------------------------------------------------------------- history

  const table = root.querySelector("table");
  onHistory((records) => {
    table.hidden = part("forget").hidden = records.length === 0;
    part("none").hidden = records.length > 0;
    const average = (list, key) => list.reduce((sum, r) => sum + r[key], 0) / list.length;
    table.tBodies[0].innerHTML = LEVELS.map(({ id, name }) => {
      const list = records.filter((record) => record.level === id);
      if (list.length === 0) return "";
      return `<tr><td>${name}</td><td>${list.length}</td>` +
        `<td>${average(list, "hints").toFixed(1).replace(".0", "")}</td>` +
        `<td>${timeText(average(list, "seconds") * 1000)}</td></tr>`;
    }).join("");
  });
  let sure = false;
  part("forget").addEventListener("click", () => {
    if (sure) clearHistory();
    sure = !sure;
    part("forget").textContent = sure ? "Tap again to clear it" : "Clear this list";
  });

  // ---------------------------------------------------------------- offline

  part("reload").addEventListener("click", () => offline.reload());

  const standalone = navigator.standalone === true ||
    matchMedia("(display-mode: standalone)").matches;
  const iphone = "standalone" in navigator;

  offline.subscribe((state) => {
    status.dataset.state = state.status;
    status.lastElementChild.textContent = TITLES[state.status];
    part("explain").textContent = state.status === "unavailable"
      ? state.reason : EXPLAIN[state.status];
    part("explain").hidden = !part("explain").textContent;

    progress.hidden = !(state.busy || state.status === "downloading") || !state.total;
    progress.max = state.total || 1;
    progress.value = state.done;

    part("reload").disabled = state.busy || state.status === "unavailable";
    part("reload").textContent = state.busy ? "Reloading…" : "Reload everything";
    part("message").textContent = state.message;
    part("message").hidden = !state.message;

    const checked = state.checkedAt
      ? `, checked ${new Date(state.checkedAt).toLocaleString([], { dateStyle: "medium", timeStyle: "short" })}`
      : "";
    part("version").textContent = state.version ? `Version ${state.version}${checked}` : "";
    part("iphone").hidden = !iphone || standalone || state.status === "unavailable";
  });

  return { setVisible: (on) => on && showSpeed() };
}
