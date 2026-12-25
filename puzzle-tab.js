// The New puzzle tab: choose a level, put the real cars in place, then play.

import { LEVELS } from "./generator.js";
import { parseGrid, shapeOf, toShape } from "./grid.js";
import { createBoard } from "./board-view.js";
import { createPlayer } from "./player.js";
import { createSheet, button, plural } from "./sheet.js";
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
      levels.hidden = true;
      player.start(parseGrid(shown[level].grid).cars, shown[level].solution, { shape: shapeOf(shown[level].grid) });
    },
    leave() {
      stop();
      render();
    },
    nextPuzzle() {
      stop();
      commands.another();
    },
  };

  const sheet = createSheet(root, commands,
    `<div class="levels" role="group" aria-label="Difficulty">${LEVELS.map(({ id, name }) =>
      `<button type="button" data-level="${id}">${name}</button>`).join("")}</div>`);
  const levels = root.querySelector(".levels");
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

    levels.hidden = false;
    for (const chip of levels.children) {
      chip.setAttribute("aria-pressed", String(chip.dataset.level === level));
    }
    board.setShape(puzzle ? shapeOf(puzzle.grid) : toShape(settings.get().board.shape));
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
      sheet.show(`Your cars can't make a puzzle at the ${name} level.`,
        "Change your cars or the size of the board in Settings.", buttons);
    } else {
      sheet.show("Making a new puzzle…", "This takes a few seconds.", buttons);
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
      levels.hidden = true;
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
