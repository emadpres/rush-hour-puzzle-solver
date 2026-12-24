// Starts the app: the three tabs, the settings and the offline status.

import { createSolveTab } from "./solve-tab.js";
import { createPuzzleTab } from "./puzzle-tab.js";
import { createSettingsTab } from "./settings-tab.js";
import { startOffline } from "./offline.js";
import { createPuzzleMaker } from "./puzzle-maker.js";
import { DEFAULT_CARS } from "./palette.js";
import { load, save } from "./store.js";

const DEFAULTS = {
  showEverything: true,
  cars: DEFAULT_CARS,
  // Sizes of the printed A4 board. `markers` is null for that board, or what
  // "Match printed markers" measured on another one. `papers` is the same for
  // four hand-made corners, once somebody showed where the grid is.
  board: { cellCm: 2.5, carHeightCm: 1, markers: null, papers: null },
};
let values = { ...DEFAULTS, ...load("settings", {}) };
const settings = {
  get: () => values,
  set(changes) {
    values = { ...values, ...changes };
    save("settings", values);
    if (changes.cars) {
      maker.carsChanged();
      puzzleTab.carsChanged();
    } else {
      solveTab.refresh();
      puzzleTab.refresh();
    }
  },
};

const offline = startOffline();
const maker = createPuzzleMaker(settings);
const solveTab = createSolveTab(document.getElementById("tab-solve"), settings);
const puzzleTab = createPuzzleTab(document.getElementById("tab-new"), settings, maker);
const settingsTab = createSettingsTab(document.getElementById("tab-settings"), settings, offline);

// ------------------------------------------------------------------- tabs

const TABS = ["solve", "new", "settings"];
const nav = document.querySelector("nav");

let open = load("tab", "solve");

function tellTabs() {
  solveTab.setVisible(open === "solve" && !document.hidden);
  puzzleTab.setVisible(open === "new" && !document.hidden);
  settingsTab.setVisible(open === "settings" && !document.hidden);
}

function openTab(name) {
  open = name;
  if (name !== "settings") save("tab", name);
  for (const tab of TABS) document.getElementById(`tab-${tab}`).hidden = tab !== name;
  for (const button of nav.children) {
    if (button.dataset.tab === name) button.setAttribute("aria-current", "page");
    else button.removeAttribute("aria-current");
  }
  tellTabs();
}
nav.addEventListener("click", (event) => {
  const button = event.target.closest("button");
  if (button) openTab(button.dataset.tab);
});
document.addEventListener("visibilitychange", tellTabs);

// --------------------------------------------------- offline status on top

const badge = document.getElementById("badge");
const banner = document.getElementById("banner");
badge.addEventListener("click", () => openTab("settings"));

const BADGES = {
  checking: "Checking",
  downloading: "Saving",
  ready: "Ready offline",
  update: "Ready offline",
  incomplete: "Not offline yet",
  unavailable: "Online only",
};

offline.subscribe((state) => {
  badge.dataset.state = state.status;
  badge.lastElementChild.textContent = BADGES[state.status];

  const saving = state.status === "downloading";
  banner.hidden = !saving && state.status !== "incomplete";
  const progress = banner.querySelector("progress");
  progress.hidden = !saving;
  progress.max = state.total || 1;
  progress.value = state.done;
  banner.querySelector("p").textContent = saving
    ? "Saving the app on this phone. Stay online for a moment."
    : "Some files are missing. Connect to the internet, then tap Reload everything in Settings.";
});

openTab(offline.justReloaded ? "settings" : open);
