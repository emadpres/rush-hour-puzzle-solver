// The Settings tab: offline status and t("Reload everything"), the cars you own,
// how to play, and what has been played.

import { PALETTE } from "./palette.js";
import { carArt } from "./car-art.js";
import { ESCAPING, STANDARD, changeShape, toShape } from "./grid.js";
import { LEVELS } from "./generator.js";
import { onHistory, clearHistory } from "./history.js";
import { timeText } from "./player.js";
import { createMatcher } from "./matcher.js";
import { createDrawingGuide } from "./drawing-guide.js";
import { createStepper } from "./stepper.js";
import { characterOf } from "./lines.js";
import { TO_RECORD } from "./voices.js";
import { load } from "./store.js";
import { t, count, digits, language, LANGUAGES, chooseLanguage } from "./i18n.js";

const TITLES = {
  checking: t("Checking the saved files"),
  downloading: t("Saving the app on this phone"),
  ready: t("Ready offline"),
  update: t("Ready offline, and a new version is out"),
  incomplete: t("Not ready offline yet"),
  unavailable: t("Online only"),
};
const EXPLAIN = {
  checking: "",
  downloading: t("Stay online until this is finished."),
  ready: t("Every file is saved and checked. You can switch off the internet."),
  update: t("This version keeps working. Tap Reload everything to get the new one."),
  incomplete: t("Some files are missing. Connect to the internet and tap Reload everything."),
};

// The papers to print come in every language.
const OWN = language === "en" ? "" : `-${language}`;
const link = (address, words) => `<a href="${address}" target="_blank" rel="noopener">${words}</a>`;

export function createSettingsTab(root, settings, voices, magic, offline) {
  root.classList.add("settings");
  root.innerHTML = `
    <div class="sheet">
      <div class="levels two" role="group" aria-label="Language, زبان">
        ${LANGUAGES.map(({ id, name }) => `<button type="button" data-language="${id}" lang="${id}"
          aria-pressed="${id === language}">${name}</button>`).join("")}
      </div>
      <div class="group">
        <div class="status" data-state="checking"><i></i><span></span></div>
        <p class="quiet" data-part="explain"></p>
        <progress max="1" value="0" hidden></progress>
        <button type="button" class="wide main" data-part="reload">${t("Reload everything")}</button>
        <p class="message" role="status" data-part="message" hidden></p>
        <p class="quiet" data-part="version"></p>
        <p class="quiet" data-part="iphone" hidden>${t("On iPhone: tap Share, then Add to Home Screen. Open the app once from its new icon while you are online, because the icon keeps its own copy of the files.")}</p>
      </div>
      <div class="group">
        <h2>${t("Talking cars")}</h2>
        <label class="switch">${t("Cars talk")}
          <input type="checkbox" id="talk-on">
        </label>
        <p class="quiet">${t("They say their hints in a bubble, and out loud when the sound is on. The speaker at the top switches the sound.")}</p>
        <div class="group" data-part="voices">
          <div class="levels two" role="group" aria-label="${t("Voice")}">
            <button type="button" data-voice="phone">${t("Phone voice")}</button>
            <button type="button" data-voice="mine">${t("My voice")}</button>
          </div>
          <p class="quiet" data-part="voice-note"></p>
          <button type="button" class="wide" data-part="try">${t("Listen")}</button>
          <ol class="takes" hidden></ol>
          <div class="more"><button type="button" data-part="takes-gone" hidden>${t("Delete my recordings")}</button></div>
        </div>
      </div>
      <div class="group">
        <h2>${t("Magic window")}</h2>
        <p class="quiet">${t("While you play, tap Magic window under the board: the hints then appear on your real board. Here you can see a 3D puzzle on any table, and check how fast this phone is.")}</p>
        <button type="button" class="wide" data-part="magic">${t("Try the magic window")}</button>
      </div>
      <div class="group">
        <h2>${t("My cars")}</h2>
        <p class="quiet">${t("New puzzles use only these. Tap one to change it: car, truck or not there.")}</p>
        <div class="garage"></div>
        <p class="quiet" data-part="count"></p>
      </div>
      <div class="group">
        <h2>${t("My board")}</h2>
        <p class="quiet">${t("A sheet of paper and a pen are enough. The app also finds the corners of a board you already have.")}</p>
        <button type="button" class="wide" data-part="draw">${t("Make one with paper and a pen")}</button>
        <p class="quiet">${t("With a printer, print the {board}, or {markers} for your own board. You can also {screen} on a laptop or tablet.", {
    board: link(`print/test-board${OWN}.pdf`, t("test board")),
    markers: link(`print/corner-markers${OWN}.pdf`, t("corner markers")),
    screen: link("screen-board.html", t("show a board")),
  })}</p>
        <div class="stepper" data-key="rows"><span>${t("Rows")}</span></div>
        <div class="stepper" data-key="cols"><span>${t("Columns")}</span></div>
        <div class="stepper" data-key="exit"><span>${t("Exit")}</span></div>
        <p class="quiet">${t("New puzzles have this size. The camera counts the squares by itself and changes this.")}</p>
        <div class="stepper" data-key="cellCm"><span>${t("One square")}</span></div>
        <div class="stepper" data-key="carHeightCm"><span>${t("Car height")}</span></div>
        <p class="quiet" data-part="limit"></p>
        <button type="button" class="wide" data-part="match">${t("Match printed markers")}</button>
        <p class="quiet" data-part="matched"></p>
        <div class="more"><button type="button" data-part="printed" hidden>${t("Use the printed board again")}</button></div>
        <p class="quiet" data-part="speed"></p>
      </div>
      <div class="group">
        <h2>${t("Playing")}</h2>
        <label class="switch">${t("Allow Show everything")}
          <input type="checkbox" id="show-everything">
        </label>
        <p class="quiet">${t("Turn this off if the whole solution is too tempting. Hints still work.")}</p>
      </div>
      <div class="group">
        <h2>${t("Played so far")}</h2>
        <p class="quiet" data-part="none">${t("Finished puzzles from New puzzle appear here.")}</p>
        <table hidden>
          <thead><tr><th>${t("Level")}</th><th>${t("Puzzles")}</th><th>${t("Hints each")}</th><th>${t("Time each")}</th></tr></thead>
          <tbody></tbody>
        </table>
        <div class="more"><button type="button" data-part="forget" hidden>${t("Clear this list")}</button></div>
      </div>
    </div>`;
  const part = (name) => root.querySelector(`[data-part="${name}"]`);
  const status = root.querySelector(".status");
  const progress = root.querySelector("progress");

  root.addEventListener("click", (event) => {
    const id = event.target.closest("[data-language]")?.dataset.language;
    if (id) chooseLanguage(id);
  });

  const box = root.querySelector("#show-everything");
  box.checked = settings.get().showEverything;
  box.addEventListener("change", () => settings.set({ showEverything: box.checked }));

  // ---------------------------------------------------------------- my cars

  const garage = root.querySelector(".garage");
  function showCars() {
    const owned = new Map(settings.get().cars.map((car) => [car.id, car.len]));
    garage.innerHTML = PALETTE.map(({ id, name, colour }) => {
      const len = owned.get(id);
      const kind = len === 3 ? t("Truck") : len === 2 ? t("Car") : t("Not there");
      return `
        <button type="button" data-id="${id}" class="${len ? "" : "gone"}"
          ${id === ESCAPING ? "disabled" : ""} aria-label="${t(name)}: ${kind}">
          ${carArt(colour, len ?? 2, true)}<span>${kind}</span>
        </button>`;
    }).join("");
    const lengths = [...owned.values()];
    const trucks = lengths.filter((len) => len === 3).length;
    part("count").textContent = t("{cars} cars and {trucks} trucks", { cars: lengths.length - trucks, trucks });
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

  // ----------------------------------------------------------- talking cars

  const talkOn = root.querySelector("#talk-on");
  const takes = root.querySelector(".takes");
  const setTalk = (changes) => {
    settings.set({ talk: { ...settings.get().talk, ...changes } });
    showTalk();
  };
  talkOn.addEventListener("change", () => setTalk({ on: talkOn.checked }));
  for (const choice of root.querySelectorAll("[data-voice]")) {
    choice.addEventListener("click", () => {
      voices.stop();
      setTalk({ voice: choice.dataset.voice });
    });
  }

  // One truck, one car and the red car, so everybody hears the difference.
  const CAST = [{ id: "G", len: 3 }, { id: "A", len: 2 }, { id: "R", len: 2 }];
  let turn = 0;
  part("try").addEventListener("click", () => {
    const car = CAST[turn % CAST.length];
    const line = TO_RECORD.find(({ key }) => key === ["over1", "better1", "free"][turn % CAST.length]);
    turn++;
    voices.say([line], characterOf(car), { always: true });
  });

  let recording = null; // { key, finish } or { key } while it starts
  let trouble = null; // { key, text }, shown under that sentence
  takes.innerHTML = TO_RECORD.map(({ key, text }) => `
    <li data-key="${key}"><span>${text}</span>
      <button type="button" data-take="play">${t("Play")}</button>
      <button type="button" data-take="record">${t("Record")}</button>
      <p class="quiet" hidden></p></li>`).join("");
  takes.addEventListener("click", async (event) => {
    const action = event.target.closest("button")?.dataset.take;
    const key = event.target.closest("li")?.dataset.key;
    if (action === "play") playBack(key, t("The sound doesn't start. Close the app, open it again, and tap Play."));
    if (action !== "record") return;
    if (recording) {
      recording.finish?.(); // tapping again ends it
      return;
    }
    trouble = null;
    recording = { key };
    showTalk();
    try {
      const button = takes.querySelector(`[data-key="${key}"] [data-take="record"]`);
      const { finish, done } = await voices.record(key, (level) => button.style.setProperty("--level", level.toFixed(2)));
      recording = { key, finish };
      showTalk();
      if (await done) playBack(key, t("It's saved. Tap Play to hear it."));
      else trouble = { key, text: t("I didn't hear anything. Please try again, close to the phone.") };
    } catch (error) {
      trouble = {
        key,
        text: error?.name === "NotAllowedError"
          ? t("The microphone is blocked. Allow it in the phone's settings for the browser you use, then try again.")
          : t("Recording didn't work on this phone ({error}).", { error: `${error?.name}: ${error?.message}` }),
      };
    }
    recording = null;
    showTalk();
  });
  function playBack(key, otherwise) {
    trouble = null;
    showTalk();
    voices.playBack(key).catch(() => {
      trouble = { key, text: otherwise };
      showTalk();
    });
  }
  let sureTakes = false;
  part("takes-gone").addEventListener("click", async () => {
    if (sureTakes) await voices.removeAll().catch(() => {});
    sureTakes = !sureTakes;
    showTalk();
  });

  function showTalk() {
    const { on, voice } = settings.get().talk;
    const have = voices.recorded();
    talkOn.checked = on;
    part("voices").hidden = !on;
    for (const choice of root.querySelectorAll("[data-voice]")) {
      choice.setAttribute("aria-pressed", String(choice.dataset.voice === voice));
    }
    takes.hidden = voice !== "mine";
    for (const item of takes.children) {
      const { key } = item.dataset;
      const mine = recording?.key === key;
      item.classList.toggle("done", have.has(key));
      const [play, record] = item.querySelectorAll("button");
      play.disabled = !have.has(key) || recording !== null;
      record.disabled = recording !== null && !mine;
      record.textContent = mine ? t("Stop") : have.has(key) ? t("Again") : t("Record");
      record.classList.toggle("live", mine);
      const note = item.querySelector("p");
      note.hidden = !mine && trouble?.key !== key;
      note.textContent = mine
        ? recording.finish ? t("Speak now, then tap Stop. The ring shows how well I hear you.") : t("Asking for the microphone…")
        : trouble?.key === key ? trouble.text : "";
    }
    const left = TO_RECORD.length - have.size;
    const mute = !voices.canSpeak();
    part("try").disabled = mute && (voice === "phone" || have.size === 0);
    part("voice-note").textContent = (voice === "phone"
      ? mute ? t("This phone has no voice for this language. The cars still talk in bubbles, or you can record your own voice.")
        : t("Small cars talk high and fast, trucks low and slow.")
      : left === TO_RECORD.length
        ? t("Tap Record, say the sentence in any language you like, then tap Stop. The recordings stay on this phone.")
        : left && mute ? t("{sentences} to go.", { sentences: count(left, "sentence") })
        : left ? t("{sentences} to go. The phone voice says those for now.", { sentences: count(left, "sentence") })
          : t("All cars use your voice now, each at its own speed."));
    part("takes-gone").hidden = voice !== "mine" || have.size === 0;
    part("takes-gone").textContent = sureTakes ? t("Tap again to delete them") : t("Delete my recordings");
  }
  voices.ready.then(showTalk);
  // Phones list their voices a moment after the start, and when one is added.
  globalThis.speechSynthesis?.addEventListener?.("voiceschanged", showTalk);
  showTalk();

  // --------------------------------------------------------------- my board

  const SIZES = {
    cellCm: { least: 1.5, most: 8, step: 0.1, name: t("size of a square") },
    carHeightCm: { least: 0, most: 5, step: 0.1, name: t("car height") },
  };
  const COUNTS = {
    rows: { name: t("rows"), text: ({ rows }) => digits(rows) },
    cols: { name: t("columns"), text: ({ cols }) => digits(cols) },
    exit: { name: t("row of the exit"), text: ({ exit }) => t("Row {n}", { n: exit + 1 }) },
  };
  const size = (cm) => t("{cm} cm ({inches} in)", { cm: digits(cm.toFixed(1)), inches: digits((cm / 2.54).toFixed(1)) });
  const setBoard = (changes) => settings.set({ board: { ...settings.get().board, ...changes } });
  const showSteps = [...root.querySelectorAll(".stepper")].map((row) => {
    const { key } = row.dataset;
    if (COUNTS[key]) {
      const shape = () => toShape(settings.get().board.shape);
      return createStepper(row, {
        name: COUNTS[key].name, text: () => COUNTS[key].text(shape()),
        change: (by) => setBoard({ shape: changeShape(shape(), key, by) }),
      });
    }
    const { least, most, step, name } = SIZES[key];
    const value = () => settings.get().board[key];
    return createStepper(row, {
      name, text: () => size(value()),
      change: (by) => setBoard({
        [key]: Math.round(Math.max(least, Math.min(most, value() + by * step)) * 10) / 10,
      }),
    });
  });
  const matcher = createMatcher({
    shape: () => toShape(settings.get().board.shape),
    done: (markers, shape) => setBoard({ markers, markerShape: shape, shape }),
  });
  part("match").addEventListener("click", () => matcher.open());
  let guide = null;
  part("draw").addEventListener("click", () => {
    guide ??= createDrawingGuide();
    guide.open();
  });
  part("magic").addEventListener("click", () => magic());
  part("printed").addEventListener("click", () => setBoard({ markers: null, shape: STANDARD }));
  function showBoard() {
    const { board } = settings.get();
    for (const show of showSteps) show();
    const height = board.carHeightCm / board.cellCm;
    part("limit").textContent = height > 0.8
      ? t("These cars are tall for their squares, so the camera may misread them. Hold the phone straight above the board.")
      : height > 0.45 ? t("With cars this tall, hold the phone almost straight above the board.") : "";
    part("limit").hidden = !part("limit").textContent;
    part("matched").textContent = board.markers
      ? t("The app knows where the markers are on your own board.")
      : t("Set up for the printed board. Match once if you use another one.");
    part("printed").hidden = !board.markers;
  }
  showBoard();

  function showSpeed() {
    const speed = load("scanSpeed", null);
    part("speed").hidden = !speed;
    if (speed) part("speed").textContent = t("Last scan: {n} looks a second, {ms} ms each.", { n: speed.perSecond, ms: speed.ms });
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
      return `<tr><td>${t(name)}</td><td>${digits(list.length)}</td>` +
        `<td>${digits(average(list, "hints").toFixed(1).replace(".0", ""))}</td>` +
        `<td>${timeText(average(list, "seconds") * 1000)}</td></tr>`;
    }).join("");
  });
  let sure = false;
  part("forget").addEventListener("click", () => {
    if (sure) clearHistory();
    sure = !sure;
    part("forget").textContent = sure ? t("Tap again to clear it") : t("Clear this list");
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
    part("reload").textContent = state.busy ? t("Reloading…") : t("Reload everything");
    part("message").textContent = state.message;
    part("message").hidden = !state.message;

    const { version } = state;
    const time = state.checkedAt && new Date(state.checkedAt)
      .toLocaleString(language === "fa" ? "fa-IR" : [], { dateStyle: "medium", timeStyle: "short" });
    part("version").textContent = !version ? ""
      : time ? t("Version {version}, checked {time}", { version, time }) : t("Version {version}", { version });
    part("iphone").hidden = !iphone || standalone || state.status === "unavailable";
  });

  return {
    refresh: showTalk,
    boardChanged: showBoard,
    carsChanged: showCars,
    setVisible(on) {
      if (on) {
        showSpeed();
        showTalk();
      } else {
        recording?.finish?.();
        voices.stop();
      }
    },
  };
}
