// The Solve tab: copy the real board into the app, then play it.

import { parseGrid, toGrid, isSolved, ESCAPING } from "./grid.js";
import { nextUnused } from "./game.js";
import { PALETTE } from "./palette.js";
import { createBoard } from "./board-view.js";
import { createPlayer } from "./player.js";
import { createSheet, button, plural } from "./sheet.js";
import { findSolution } from "./worker-client.js";
import { load, save } from "./store.js";

const EXAMPLE = ["AA...B", "C..D.B", "CRRD.B", "C..D..", "E...FF", "E.GGG."];
const IDS = PALETTE.map((entry) => entry.id);

const PROBLEMS = {
  "no-escaping-car": "Now add the red car. It goes in the row with the exit.",
  "escaping-car-wrong-row": "The red car must be in the row with the exit.",
  "escaping-car-vertical": "The red car must point towards the exit.",
};

export function createSolveTab(root, settings) {
  let editing = true;
  let cars = [];
  let colour = ESCAPING;
  let undo = [];
  let message = null; // overrides the usual text once
  let busy = false;

  const commands = {
    undoEdit() {
      cars = undo.at(-1);
      undo = undo.slice(0, -1);
      message = null;
      render();
    },
    clear() {
      edit([]);
      colour = ESCAPING;
      render();
    },
    example() {
      edit(parseGrid(EXAMPLE).cars);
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
          player.start(asked, result.moves);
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
      openEditor([]);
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

  const player = createPlayer({
    board, sheet, settings,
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
  }

  function openEditor(next) {
    player.stop();
    editing = true;
    cars = next;
    undo = [];
    message = null;
    colour = next.length ? nextUnused(IDS, next, colour) : ESCAPING;
    render();
  }

  function keep(playing = null) {
    save("solve", { editing, cars, colour, playing });
  }

  function render() {
    const { problems } = parseGrid(toGrid(cars));
    const problem = problems[0];
    const already = !problem && isSolved(cars);
    board.setMode("edit");
    board.setCars(cars);
    board.setMarks({ wrong: cars.length ? problems.flatMap((p) => p.cells) : [] });

    palette.hidden = false;
    for (const chip of palette.children) {
      chip.classList.toggle("used", cars.some((car) => car.id === chip.dataset.id));
      chip.setAttribute("aria-pressed", String(chip.dataset.id === colour));
    }

    let text = message;
    if (!text && cars.length === 0) text = "Copy your board: choose a colour, then drag over 2 or 3 squares.";
    if (!text && problem) text = PROBLEMS[problem.code] ?? "Something on this board isn't right.";
    if (!text && already) text = "The red car is already at the exit.";
    if (!text) text = `${plural(cars.length, "car")} on the board. Is that all of them?`;

    sheet.show(text, cars.length ? "Tap a car to remove it." : "", [
      button("undoEdit", "Undo", { off: undo.length === 0 }),
      cars.length ? button("clear", "Clear") : button("example", "Example"),
      button("solve", busy ? "Thinking…" : "Solve it", {
        main: true, off: busy || already || cars.length === 0 || problems.length > 0,
      }),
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
    setVisible: (on) => player.setVisible(on),
  };
}
