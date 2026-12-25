// Starts the app: the three tabs, the settings and the offline status.

import { createSolveTab } from "./solve-tab.js";
import { createPuzzleTab } from "./puzzle-tab.js";
import { createSettingsTab } from "./settings-tab.js";
import { startOffline } from "./offline.js";
import { createPuzzleMaker } from "./puzzle-maker.js";
import { createVoices } from "./voices.js";
import { createMagicView } from "./magic-view.js";
import { DEFAULT_CARS } from "./palette.js";
import { STANDARD, sameShape, toShape } from "./grid.js";
import { load, save } from "./store.js";
import { t, translatePage } from "./i18n.js";

translatePage();

const DEFAULTS = {
  showEverything: true,
  cars: DEFAULT_CARS,
  // Sizes of the printed A4 board. `shape` is the board that was scanned last,
  // or chosen here. `markers` is null for the printed board, or what "Match
  // printed markers" measured on another one, which has `markerShape`. `papers`
  // is the same for four hand-made corners, see toPapers() in geometry.js.
  board: {
    cellCm: 2.5, carHeightCm: 1, shape: STANDARD, markers: null, markerShape: STANDARD, papers: null,
  },
  // Talking cars: bubbles, sound, and whose voice: "phone" or "mine".
  talk: { on: true, sound: true, voice: "phone" },
};
let values = { ...DEFAULTS, ...load("settings", {}) };
const settings = {
  get: () => values,
  set(changes) {
    const before = toShape(values.board.shape);
    values = { ...values, ...changes };
    save("settings", values);
    showSound();
    if (changes.cars || !sameShape(before, toShape(values.board.shape))) {
      maker.changed();
      puzzleTab.changed();
    }
    if (changes.cars) settingsTab.carsChanged();
    else {
      settingsTab.boardChanged();
      solveTab.refresh();
      puzzleTab.refresh();
    }
  },
};

const offline = startOffline();
const maker = createPuzzleMaker(settings);
const voices = createVoices(settings);
let magicView = null;
/** Opens the magic window: for a game on the real board, or the tests. */
function magic(game = null) {
  magicView ??= createMagicView(voices, settings);
  magicView.open(game);
}
const solveTab = createSolveTab(document.getElementById("tab-solve"), settings, voices, magic);
const puzzleTab = createPuzzleTab(document.getElementById("tab-new"), settings, voices, magic, maker);
const settingsTab = createSettingsTab(document.getElementById("tab-settings"), settings, voices, magic, offline);

// ------------------------------------------------------------ sound on top

const sound = document.getElementById("sound");
function showSound() {
  const { on, sound: loud } = values.talk;
  sound.hidden = !on;
  sound.setAttribute("aria-pressed", String(loud));
}
sound.addEventListener("click", () => {
  const { talk } = values;
  settings.set({ talk: { ...talk, sound: !talk.sound } });
  if (talk.sound) voices.stop();
  settingsTab.refresh();
});
showSound();

// ------------------------------------------------------------------- tabs

const TABS = ["solve", "new", "settings"];
const nav = document.querySelector("nav");

// After another language was chosen, Settings opens again, once.
let open = load("comeBackTo", null) ?? load("tab", "solve");
save("comeBackTo", null);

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
  checking: t("Checking"),
  downloading: t("Saving"),
  ready: t("Ready offline"),
  update: t("Ready offline"),
  incomplete: t("Not offline yet"),
  unavailable: t("Online only"),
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
    ? t("Saving the app on this phone. Stay online for a moment.")
    : t("Some files are missing. Connect to the internet, then tap Reload everything in Settings.");
});

openTab(offline.justReloaded ? "settings" : open);
