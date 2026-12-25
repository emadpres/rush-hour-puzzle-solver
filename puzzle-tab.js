// The New puzzle tab: choose a level, put the real cars in place, then play.

import { LEVELS } from "./generator.js";
import { parseGrid, shapeOf, toShape } from "./grid.js";
import { createBoard } from "./board-view.js";
import { createPlayer } from "./player.js";
import { createSheet, button, plural } from "./sheet.js";
import { createSizeSteppers } from "./stepper.js";
import { MANY_TRUCKS, withMoreTrucks } from "./puzzle-maker.js";
import { addRecord } from "./history.js";
import { load, save } from "./store.js";

export function createPuzzleTab(root, settings, voices, magic, maker) {
  let level = "easy";
  let shown = {}; // the puzzle on offer for each level
  let playing = false;
  let visible = false;

  const commands = {
    another() {
      shown[level] = maker.take(level);
      render();
    },
    begin() {
      playing = true;
      showChoices(false);
      player.start(parseGrid(shown[level].grid).cars, shown[level].solution, { shape: shapeOf(shown[level].grid) });
    },
    leave() {
      stop();
      render();
    },
    trucks() {
      settings.set({ cars: withMoreTrucks(settings.get().cars) });
      render();
    },
    tryAgain() {
      maker.tryAgain(level);
      render();
    },
    nextPuzzle() {
      stop();
      commands.another();
    },
  };

  const sheet = createSheet(root, commands,
    `<div class="levels" role="group" aria-label="Difficulty">${LEVELS.map(({ id, name }) =>
      `<button type="button" data-level="${id}">${name}</button>`).join("")}</div>
    <div class="sizes" role="group" aria-label="Size of the board"></div>`);
  const levels = root.querySelector(".levels");
  const sizes = root.querySelector(".sizes");
  const shape = () => toShape(settings.get().board.shape);
  // The same numbers as in Settings, under My board.
  const showSize = createSizeSteppers(sizes, {
    shape,
    change: (next) => settings.set({ board: { ...settings.get().board, shape: next } }),
  });
  function showChoices(on) {
    levels.hidden = sizes.hidden = !on;
  }
  const board = createBoard(sheet.board, { onMove: (move) => player.onMove(move) });

  const player = createPlayer({
    board, sheet, settings, voices, magic,
    leave: { do: "leave", label: "Stop" },
    next: { do: "nextPuzzle", label: "Next puzzle" },
    changed: keep,
    won(result) {
      const { score, grid } = shown[level];
      addRecord({ level, score, grid: grid.join("/"), ...result });
    },
  });
  Object.assign(commands, player.commands);

  levels.addEventListener("click", (event) => {
    const chosen = event.target.closest("button")?.dataset.level;
    if (!chosen) return;
    level = chosen;
    render();
  });

  function stop() {
    player.stop();
    playing = false;
  }

  function keep(state = null) {
    save("puzzle", { level, shown, playing: playing ? state : null });
  }

  function render() {
    if (playing) return player.refresh();
    if (!shown[level] && visible) shown[level] = maker.take(level);
    const puzzle = shown[level];

    showChoices(true);
    showSize();
    for (const chip of levels.children) {
      chip.setAttribute("aria-pressed", String(chip.dataset.level === level));
    }
    board.setShape(puzzle ? shapeOf(puzzle.grid) : shape());
    board.setMode("watch");
    board.setMarks();
    board.setCars(puzzle ? parseGrid(puzzle.grid).cars : [], { animate: false });

    const buttons = [
      button("another", "Another one", { off: !puzzle }),
      button("begin", "Start", { main: true, off: !puzzle }),
    ];
    if (puzzle) {
      const tricks = puzzle.backwards
        ? `, ${plural(puzzle.backwards, "surprising step")}` : "";
      sheet.show("Put your cars like this, then start.",
        `${plural(puzzle.grid.join("").match(/([A-Z])(?!.*\1)/g).length, "car")}, ` +
          `${plural(puzzle.moves, "move")}${tricks}`, buttons);
    } else if (maker.isImpossible(level)) {
      const { name } = LEVELS.find((entry) => entry.id === level);
      const { rows, cols } = shape();
      const { cars } = settings.get();
      if (maker.isSmall()) {
        sheet.show(`This board is too small for ${name}.`, "Take more rows or columns, or an easier level.", buttons);
      } else {
        const few = cars.length < 12;
        const more = !few && cars.filter((car) => car.len === 3).length < Math.min(MANY_TRUCKS, cars.length - 1);
        sheet.show(`I can't find a puzzle at the ${name} level.`,
          `${plural(cars.length, "car")} on ${rows * cols} squares have a lot of room, so the way out is easy. ` +
            (more ? "More trucks (3 squares long) fill the board better."
              : few ? "Add more cars in Settings, under My cars." : "Take a smaller board, or an easier level."),
          [button("tryAgain", "Try again"), ...(more ? [button("trucks", "Use more trucks", { main: true })] : [])]);
      }
    } else {
      sheet.show(maker.isTaking(level) ? "Still looking…" : "Making a new puzzle…",
        maker.isTaking(level) ? "Hard puzzles on a big board take a bit longer." : "This takes a few seconds.", buttons);
    }
    keep();
  }

  maker.onReady(() => {
    if (visible && !playing && !shown[level]) render();
  });

  // -------------------------------------------------- carry on after closing

  const saved = load("puzzle", null);
  try {
    if (LEVELS.some((entry) => entry.id === saved.level)) level = saved.level;
    for (const { id } of LEVELS) {
      if (saved.shown[id] && maker.fits(saved.shown[id])) shown[id] = saved.shown[id];
    }
    if (saved.playing && shown[level]) {
      playing = true;
      showChoices(false);
      player.resume(saved.playing);
    }
  } catch {
    playing = false; // Nothing saved yet.
  }
  if (!playing) render();

  return {
    refresh: () => render(),
    setVisible(on) {
      visible = on;
      player.setVisible(on);
      if (on) render();
    },
    /** Puzzles that need a car or a board that is gone are replaced. */
    changed() {
      if (playing) return;
      for (const { id } of LEVELS) {
        if (shown[id] && !maker.fits(shown[id])) delete shown[id];
      }
      keep();
    },
  };
}
