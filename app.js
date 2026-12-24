// Starts the app: the three tabs, the settings and the offline status.

import { createSolveTab } from "./solve-tab.js";
import { createPuzzleTab } from "./puzzle-tab.js";
import { createSettingsTab } from "./settings-tab.js";
import { startOffline } from "./offline.js";
import { load, save } from "./store.js";

const DEFAULTS = { showEverything: true };
let values = { ...DEFAULTS, ...load("settings", {}) };
const settings = {
  get: () => values,
  set(changes) {
    values = { ...values, ...changes };
    save("settings", values);
    solveTab.refresh();
  },
};

const offline = startOffline();
const solveTab = createSolveTab(document.getElementById("tab-solve"), settings);
createPuzzleTab(document.getElementById("tab-new"));
createSettingsTab(document.getElementById("tab-settings"), settings, offline);

// ------------------------------------------------------------------- tabs

const TABS = ["solve", "new", "settings"];
const nav = document.querySelector("nav");

function openTab(name) {
  for (const tab of TABS) document.getElementById(`tab-${tab}`).hidden = tab !== name;
  for (const button of nav.children) {
    if (button.dataset.tab === name) button.setAttribute("aria-current", "page");
    else button.removeAttribute("aria-current");
  }
  if (name !== "solve") solveTab.pause();
}
nav.addEventListener("click", (event) => {
  const button = event.target.closest("button");
  if (button) openTab(button.dataset.tab);
});
document.addEventListener("visibilitychange", () => {
  if (document.hidden) solveTab.pause();
});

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

// Opened directly on a tab after "Reload everything".
if (offline.justReloaded) openTab("settings");
