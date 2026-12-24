// The Solve tab: copy the real board into the app, then play it.

import { parseGrid, toGrid, isSolved, ESCAPING } from "./grid.js";
import { nextUnused } from "./game.js";
import { PALETTE } from "./palette.js";
import { createBoard } from "./board-view.js";
import { createPlayer } from "./player.js";
import { createSheet, button, more, plural } from "./sheet.js";
import { findSolution } from "./worker-client.js";
import { createScanner, toCanvas } from "./scanner.js";
import { readCars } from "./car-reader.js";
import { angleLimit } from "./guide.js";
import { flatten } from "./vision-client.js";
import { createCornerDialog } from "./corner-editor.js";
import { createDrawingGuide } from "./drawing-guide.js";
import { PRINTED_MARKERS, measureMarkers } from "./geometry.js";
import { load, save } from "./store.js";

const EXAMPLE = ["AA...B", "C..D.B", "CRRD.B", "C..D..", "E...FF", "E.GGG."];
const IDS = PALETTE.map((entry) => entry.id);

const PROBLEMS = {
  "no-escaping-car": "Now add the red car. It goes in the row with the exit.",
  "escaping-car-wrong-row": "The red car must be in the row with the exit.",
  "escaping-car-vertical": "The red car must point towards the exit.",
};

export function createSolveTab(root, settings, voices, magic) {
  let editing = true;
  let cars = [];
  let colour = ESCAPING;
  let undo = [];
  let message = null; // overrides the usual text once
  let busy = false;
  let scanning = false;
  let advice = null; // what the scanner said last
  let photo = null; // canvas of the board from above, never saved
  let shot = null; // { picture, grid } as it was photographed, never saved
  let read = null; // the cars the camera found, while nobody changed them
  let doubtful = []; // squares that somebody should check
  let plain = false; // the real cars have no colours, like white paper
  let visible = false;

  const commands = {
    undoEdit() {
      cars = undo.at(-1);
      undo = undo.slice(0, -1);
      message = null;
      render();
    },
    clear() {
      edit([]);
      plain = false;
      colour = ESCAPING;
      render();
    },
    example() {
      edit(parseGrid(EXAMPLE).cars);
      plain = false;
      colour = nextUnused(IDS, cars, colour);
      render();
    },
    async solve() {
      const asked = cars;
      busy = true;
      render();
      let result = null;
      try {
        result = await findSolution(asked);
      } catch {
        // Explained below.
      }
      busy = false;
      if (!editing) return;
      if (cars === asked) {
        if (result?.status === "solved") {
          editing = false;
          message = null;
          palette.hidden = true;
          showPhoto(null);
          player.start(asked, result.moves, { plain });
          return;
        }
        message = result
          ? "This board can't be solved. Check that every car is in the right place."
          : "Something went wrong while solving. Please try again.";
      }
      render();
    },
    change() {
      openEditor(player.cars());
    },
    fresh() {
      plain = false;
      openEditor([]);
    },
    scan() {
      scanning = true;
      render();
      scanner.start();
    },
    byHand() {
      stopScanning();
      render();
    },
    takeNow() {
      scanner.take();
    },
    draw() {
      if (scanning) stopScanning();
      render();
      guide.open();
    },
    corners: () => showCorners(shot.picture, shot.grid),
    hidePhoto() {
      showPhoto(null);
      render();
    },
  };

  const sheet = createSheet(root, commands,
    '<div class="palette" role="group" aria-label="Car colours"></div>');
  const palette = root.querySelector(".palette");

  const board = createBoard(sheet.board, {
    colour: () => colour,
    onPlace(car) {
      edit([...cars.filter((other) => other.id !== car.id), car]);
      colour = nextUnused(IDS, cars, colour);
      render();
    },
    onRemove(id) {
      edit(cars.filter((car) => car.id !== id));
      colour = id;
      render();
    },
    onShort() {
      message = "Now tap the other end, or drag over 2 or 3 squares.";
      render();
    },
    onMove: (move) => player.onMove(move),
  });

  const cameraView = document.createElement("div");
  cameraView.hidden = true;
  sheet.board.after(cameraView);
  const height = () => {
    const { carHeightCm, cellCm } = settings.get().board;
    return carHeightCm / cellCm;
  };
  const scanner = createScanner(cameraView, {
    markers: () => settings.get().board.markers ?? PRINTED_MARKERS,
    papers: () => settings.get().board.papers ?? null,
    guide: () => ({ limit: angleLimit(height()) }),
    height,
    onAdvice(next) {
      advice = next;
      render();
    },
    onPhoto({ picture, flat }) {
      stopScanning();
      render();
      if (flat?.sure) usePhoto(picture, flat);
      else showCorners(picture, flat?.grid ?? null);
    },
    onProblem(text) {
      stopScanning();
      message = text;
      render();
    },
  });

  const cornerDialog = createCornerDialog();
  const guide = createDrawingGuide({ camera: () => commands.scan() });

  function usePhoto(picture, flat) {
    // New corners for the same photo keep the cars somebody traced.
    const fresh = shot?.picture !== picture || cars === read;
    shot = { picture, grid: flat.grid };
    showPhoto(toCanvas(flat));
    if (fresh) {
      const found = readCars(flat);
      edit(found.cars);
      read = found.cars;
      doubtful = found.doubtful;
      plain = found.plain;
      colour = nextUnused(IDS, cars, ESCAPING);
    }
    if (cars.length === 0) message = "Got it! Now trace each car: choose its colour and drag along it.";
    else if (fresh) {
      message = doubtful.length
        ? `I see ${plural(cars.length, "car")}. Please check the striped squares.`
        : `I see ${plural(cars.length, "car")}. Is that right?`;
    }
    render();
  }

  /** Lets the person show where the corners are. */
  async function showCorners(picture, first) {
    const grid = await cornerDialog.open(picture, first);
    if (!grid) return;
    let flat = null;
    try {
      const copy = { ...picture, data: picture.data.slice() };
      flat = await flatten(copy, {}, { grid, papers: null });
    } catch {
      // Explained below.
    }
    if (!flat) {
      message = "That didn't work. Please try another photo.";
      render();
      return;
    }
    if (flat.dice) {
      // Next time the papers alone are enough, while they stay there.
      const papers = measureMarkers(grid, flat.dice);
      if (papers) {
        settings.set({ board: { ...settings.get().board, papers: [0, 1, 2, 3].map((i) => papers[i]) } });
      }
    }
    usePhoto(picture, flat);
  }

  function stopScanning() {
    scanning = false;
    advice = null;
    scanner.stop();
  }

  function showPhoto(canvas) {
    photo = canvas;
    if (!canvas) shot = null;
    board.setPhoto(canvas);
  }

  const player = createPlayer({
    board, sheet, settings, voices, magic,
    leave: { do: "change", label: "Change board" },
    next: { do: "fresh", label: "New board" },
    changed: keep,
  });
  Object.assign(commands, player.commands);

  palette.innerHTML = PALETTE.map(({ id, name, colour: hex }) => `
    <button type="button" class="chip" data-id="${id}" aria-label="${name}" title="${name}">
      <span style="--c:${hex}"></span>
    </button>`).join("");
  palette.addEventListener("click", (event) => {
    const chip = event.target.closest(".chip");
    if (!chip) return;
    colour = chip.dataset.id;
    board.cancel();
    message = null;
    render();
  });

  function edit(next) {
    undo = [...undo.slice(-49), cars];
    cars = next;
    message = null;
    doubtful = [];
  }

  function openEditor(next) {
    player.stop();
    showPhoto(null);
    editing = true;
    cars = next;
    undo = [];
    message = null;
    colour = next.length ? nextUnused(IDS, next, colour) : ESCAPING;
    render();
  }

  function keep(playing = null) {
    save("solve", { editing, cars, colour, plain, playing });
  }

  function render() {
    sheet.board.hidden = scanning;
    cameraView.hidden = !scanning;
    if (scanning) {
      palette.hidden = true;
      sheet.show(advice?.text ?? "", advice?.stuck
        ? "Can't it find your board? Tap Take it now, then show the corners yourself."
        : "The app takes the photo by itself.", [
        button("byHand", "Enter by hand"),
        button("takeNow", "Take it now", { off: !advice?.canTake }),
        more(button("draw", "No board? Draw one")),
      ]);
      return;
    }

    const { problems } = parseGrid(toGrid(cars));
    const problem = problems[0];
    const already = !problem && isSolved(cars);
    board.setMode("edit");
    board.setCars(cars);
    board.setMarks({ wrong: cars.length ? [...problems.flatMap((p) => p.cells), ...doubtful] : [] });

    palette.hidden = false;
    for (const chip of palette.children) {
      chip.classList.toggle("used", cars.some((car) => car.id === chip.dataset.id));
      chip.setAttribute("aria-pressed", String(chip.dataset.id === colour));
    }

    let text = message;
    if (!text && cars.length === 0) text = "Copy your board with the camera, or choose a colour and drag over 2 or 3 squares.";
    if (!text && problem) text = PROBLEMS[problem.code] ?? "Something on this board isn't right.";
    if (!text && already) text = "The red car is already at the exit.";
    if (!text) text = `${plural(cars.length, "car")} on the board. Is that all of them?`;

    const canSolve = !busy && !already && cars.length > 0 && problems.length === 0;
    const quiet = [button("scan", photo ? "New photo" : "Use the camera")];
    if (photo) quiet.push(button("corners", "Move corners"), button("hidePhoto", "Hide photo"));
    sheet.show(text, cars.length === 0 ? ""
      : photo ? "Tap a car to remove it, or drag to add one."
        : "Tap a car to remove it.",
      cars.length || photo
        ? [
            button("undoEdit", "Undo", { off: undo.length === 0 }),
            button("clear", "Clear", { off: cars.length === 0 }),
            button("solve", busy ? "Thinking…" : "Solve it", { main: true, off: !canSolve }),
            more(...quiet),
          ]
        : [
            button("example", "Example"),
            button("scan", "Use the camera", { main: true }),
            more(...(undo.length ? [button("undoEdit", "Undo")] : []), button("draw", "No board? Draw one")),
          ]);
    keep();
  }

  // -------------------------------------------------- carry on after closing

  function restore() {
    const saved = load("solve", null);
    const good = (list) => {
      const { cars: read, problems } = parseGrid(toGrid(list));
      return read.length === list.length && !problems.some((p) => p.code === "not-a-car");
    };
    try {
      if (!good(saved.cars)) return;
      cars = saved.cars;
      plain = saved.plain === true;
      if (IDS.includes(saved.colour)) colour = saved.colour;
      if (saved.playing && good(saved.playing.game.cars)) {
        editing = false;
        palette.hidden = true;
        player.resume(saved.playing);
      }
    } catch {
      editing = true; // Nothing saved, or saved by an older version.
    }
  }

  restore();
  if (editing) render();

  return {
    refresh: () => (editing ? render() : player.refresh()),
    setVisible(on) {
      player.setVisible(on);
      // The camera is only on while it is being looked at.
      if (scanning && visible && !on) scanner.stop();
      if (scanning && !visible && on) scanner.start();
      visible = on;
    },
  };
}
