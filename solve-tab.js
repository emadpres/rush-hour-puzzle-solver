// The Solve tab: copy the real board into the app, then play it.

import {
  parseGrid, toGrid, toShape, sameShape, isSolved, usualExit, carCells, STANDARD, ESCAPING,
} from "./grid.js";
import { nextUnused } from "./game.js";
import { PALETTE } from "./palette.js";
import { createBoard } from "./board-view.js";
import { createPlayer } from "./player.js";
import { createSheet, button, more } from "./sheet.js";
import { findSolution } from "./worker-client.js";
import { createScanner, toCanvas } from "./scanner.js";
import { readCars } from "./car-reader.js";
import { angleLimit } from "./guide.js";
import { flatten } from "./vision-client.js";
import { createCornerDialog } from "./corner-editor.js";
import { createDrawingGuide } from "./drawing-guide.js";
import { PRINTED_MARKERS, measureMarkers, toPapers } from "./geometry.js";
import { load, save } from "./store.js";
import { t, count } from "./i18n.js";

const EXAMPLE = ["AA...B", "C..D.B", "CRRD.B", "C..D..", "E...FF", "E.GGG."];
const IDS = PALETTE.map((entry) => entry.id);

const PROBLEMS = {
  "no-escaping-car": t("Now add the red car. It goes in the row with the exit."),
  "escaping-car-wrong-row": t("The red car must be in the row with the exit."),
  "escaping-car-vertical": t("The red car must point towards the exit."),
};

export function createSolveTab(root, settings, voices, magic) {
  let editing = true;
  let shape = toShape(settings.get().board.shape); // rows, columns and the exit
  let cars = [];
  let colour = ESCAPING;
  let undo = []; // { cars, shape }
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
      ({ cars, shape } = undo.at(-1));
      undo = undo.slice(0, -1);
      remember();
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
      edit(parseGrid(EXAMPLE).cars, STANDARD);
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
        result = await findSolution(asked, shape);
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
          player.start(asked, result.moves, { plain, shape });
          return;
        }
        message = result?.status === "too-big"
          ? t("That's too much for me: there are millions of ways to drive here. Is a car missing?")
          : result ? t("This board can't be solved. Check that every car is in the right place.")
            : t("Something went wrong while solving. Please try again.");
      }
      render();
    },
    change() {
      openEditor(player.cars(), shape);
    },
    fresh() {
      plain = false;
      openEditor([], toShape(settings.get().board.shape));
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
    corners: () => showCorners(shot.picture, shot.grid, shape),
    hidePhoto() {
      showPhoto(null);
      render();
    },
  };

  const sheet = createSheet(root, commands,
    `<div class="palette" role="group" aria-label="${t("Car colours")}"></div>`);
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
      message = t("Now tap the other end, or drag over 2 or 3 squares.");
      render();
    },
    onExit(row) {
      edit(cars, { ...shape, exit: row });
      remember();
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
    papers: () => toPapers(settings.get().board.papers),
    shape: () => (settings.get().board.markers ? toShape(settings.get().board.markerShape) : STANDARD),
    expect: () => toShape(settings.get().board.shape),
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
      else showCorners(picture, flat?.grid ?? null, flat?.rows ? flat : settings.get().board.shape);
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
    // Without an arrow, the exit is where it was on a board of this size.
    const known = [shape, toShape(settings.get().board.shape)]
      .find(({ rows, cols }) => rows === flat.rows && cols === flat.cols);
    const now = toShape({ ...flat, exit: flat.exit ?? known?.exit ?? usualExit(flat.rows) });
    showPhoto(toCanvas(flat));
    if (!fresh && !sameShape(now, shape)) edit(cars.filter((car) => isOn(car, now)), now);
    if (fresh) {
      const found = readCars(flat, now);
      edit(found.cars, now);
      read = found.cars;
      doubtful = found.doubtful;
      plain = found.plain;
      colour = nextUnused(IDS, cars, ESCAPING);
    }
    remember();
    if (cars.length === 0) message = t("Got it! Now trace each car: choose its colour and drag along it.");
    else if (fresh) {
      message = doubtful.length
        ? t("I see {cars}. Please check the striped squares.", { cars: count(cars.length, "car") })
        : t("I see {cars}. Is that right?", { cars: count(cars.length, "car") });
    }
    render();
  }

  /** Lets the person show where the corners are. */
  async function showCorners(picture, first, guess) {
    const shown = await cornerDialog.open(picture, first, toShape(guess));
    if (!shown) return;
    const { grid } = shown;
    let flat = null;
    try {
      const copy = { ...picture, data: picture.data.slice() };
      flat = await flatten(copy, {}, { grid, papers: null, shape: shown.shape });
    } catch {
      // Explained below.
    }
    if (!flat) {
      message = t("That didn't work. Please try another photo.");
      render();
      return;
    }
    flat.exit ??= shown.shape.exit;
    if (flat.dice) {
      // Next time the papers alone are enough, while they stay there.
      const papers = measureMarkers(grid, flat.dice, flat);
      if (papers) {
        const { rows, cols } = flat;
        const corners = [0, 1, 2, 3].map((i) => papers[i]);
        settings.set({ board: { ...settings.get().board, papers: { corners, rows, cols } } });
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
    leave: { do: "change", label: t("Change board") },
    next: { do: "fresh", label: t("New board") },
    changed: keep,
  });
  Object.assign(commands, player.commands);

  palette.innerHTML = PALETTE.map(({ id, name, colour: hex }) => `
    <button type="button" class="chip" data-id="${id}" aria-label="${t(name)}" title="${t(name)}">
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

  function edit(next, itsShape = shape) {
    undo = [...undo.slice(-49), { cars, shape }];
    cars = next;
    shape = itsShape;
    message = null;
    doubtful = [];
  }

  const isOn = (car, { rows, cols }) => carCells(car).every(([row, col]) => row < rows && col < cols);

  /** New puzzles and the next empty board have this shape too. */
  function remember() {
    const { board: saved } = settings.get();
    if (!sameShape(toShape(saved.shape), shape)) settings.set({ board: { ...saved, shape } });
  }

  function openEditor(next, itsShape) {
    player.stop();
    shape = itsShape;
    showPhoto(null);
    editing = true;
    cars = next;
    undo = [];
    message = null;
    colour = next.length ? nextUnused(IDS, next, colour) : ESCAPING;
    render();
  }

  function keep(playing = null) {
    save("solve", { editing, cars, shape, colour, plain, playing });
  }

  function render() {
    sheet.board.hidden = scanning;
    cameraView.hidden = !scanning;
    if (scanning) {
      palette.hidden = true;
      sheet.show(advice?.text ?? "", advice?.stuck
        ? t("Can't it find your board? Tap Take it now, then show the corners yourself.")
        : t("The app takes the photo by itself."), [
        button("byHand", t("Enter by hand")),
        button("takeNow", t("Take it now"), { off: !advice?.canTake }),
        more(button("draw", t("No board? Draw one"))),
      ]);
      return;
    }

    const { problems } = parseGrid(toGrid(cars, shape), { exitRow: shape.exit });
    const problem = problems[0];
    const already = !problem && isSolved(cars, shape);
    board.setShape(shape);
    board.setMode("edit");
    board.setCars(cars);
    board.setMarks({ wrong: cars.length ? [...problems.flatMap((p) => p.cells), ...doubtful] : [] });

    palette.hidden = false;
    for (const chip of palette.children) {
      chip.classList.toggle("used", cars.some((car) => car.id === chip.dataset.id));
      chip.setAttribute("aria-pressed", String(chip.dataset.id === colour));
    }

    let text = message;
    if (!text && cars.length === 0) text = t("Copy your board with the camera, or choose a colour and drag over 2 or 3 squares.");
    if (!text && problem) text = PROBLEMS[problem.code] ?? t("Something on this board isn't right.");
    if (!text && already) text = t("The red car is already at the exit.");
    if (!text) text = t("{cars} on the board. Is that all of them?", { cars: count(cars.length, "car") });

    const canSolve = !busy && !already && cars.length > 0 && problems.length === 0;
    const quiet = [button("scan", photo ? t("New photo") : t("Use the camera"))];
    if (photo) quiet.push(button("corners", t("Move corners")), button("hidePhoto", t("Hide photo")));
    const wrongExit = cars.length > 0 && ["no-escaping-car", "escaping-car-wrong-row"].includes(problem?.code);
    sheet.show(text, wrongExit ? t("Is the exit in another row? Tap next to that row, on the right.")
      : cars.length === 0 ? ""
      : photo ? t("Tap a car to remove it, or drag to add one.")
        : t("Tap a car to remove it."),
      cars.length || photo
        ? [
            button("undoEdit", t("Undo"), { off: undo.length === 0 }),
            button("clear", t("Clear"), { off: cars.length === 0 }),
            button("solve", busy ? t("Thinking…") : t("Solve it"), { main: true, off: !canSolve }),
            more(...quiet),
          ]
        : [
            button("example", t("Example")),
            button("scan", t("Use the camera"), { main: true }),
            more(...(undo.length ? [button("undoEdit", t("Undo"))] : []), button("draw", t("No board? Draw one"))),
          ]);
    keep();
  }

  // -------------------------------------------------- carry on after closing

  function restore() {
    const saved = load("solve", null);
    const good = (list, on) => {
      const { cars: read, problems } = parseGrid(toGrid(list, on));
      return read.length === list.length && !problems.some((p) => p.code === "not-a-car");
    };
    try {
      const itsShape = toShape(saved.shape);
      if (!good(saved.cars, itsShape)) return;
      cars = saved.cars;
      if (cars.length > 0) shape = itsShape;
      plain = saved.plain === true;
      if (IDS.includes(saved.colour)) colour = saved.colour;
      if (saved.playing && good(saved.playing.game.cars, toShape(saved.playing.game.shape))) {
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
    refresh() {
      // Another size in Settings, and nothing here that it would destroy.
      const wanted = toShape(settings.get().board.shape);
      if (editing && !photo && !sameShape(wanted, shape) && cars.every((car) => isOn(car, wanted))) edit(cars, wanted);
      if (editing) render();
      else player.refresh();
    },
    setVisible(on) {
      player.setVisible(on);
      // The camera is only on while it is being looked at.
      if (scanning && visible && !on) scanner.stop();
      if (scanning && !visible && on) scanner.start();
      visible = on;
    },
  };
}
