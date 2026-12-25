// The New puzzle tab: choose a level, put the real cars in place, then play.

import { LEVELS } from "./generator.js";
import { parseGrid, shapeOf, toShape } from "./grid.js";
import { createBoard } from "./board-view.js";
import { createPlayer } from "./player.js";
import { createSheet, button } from "./sheet.js";
import { createSizeSteppers } from "./stepper.js";
import { MANY_TRUCKS, withMoreTrucks } from "./puzzle-maker.js";
import { addRecord } from "./history.js";
import { load, save } from "./store.js";
import { t, count } from "./i18n.js";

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
    `<div class="levels" role="group" aria-label="${t("Difficulty")}">${LEVELS.map(({ id, name }) =>
      `<button type="button" data-level="${id}">${t(name)}</button>`).join("")}</div>
    <div class="sizes" role="group" aria-label="${t("Size of the board")}"></div>`);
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
    leave: { do: "leave", label: t("Stop") },
    next: { do: "nextPuzzle", label: t("Next puzzle") },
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
      button("another", t("Another one"), { off: !puzzle }),
      button("begin", t("Start"), { main: true, off: !puzzle }),
    ];
    if (puzzle) {
      const cars = count(new Set(puzzle.grid.join("").replaceAll(".", "")).size, "car");
      const moves = count(puzzle.moves, "move");
      sheet.show(t("Put your cars like this, then start."),
        puzzle.backwards
          ? t("{cars}, {moves}, {tricks}", { cars, moves, tricks: count(puzzle.backwards, "surprising step") })
          : t("{cars}, {moves}", { cars, moves }), buttons);
    } else if (maker.isImpossible(level)) {
      const name = t(LEVELS.find((entry) => entry.id === level).name);
      const { rows, cols } = shape();
      const { cars } = settings.get();
      if (maker.isSmall()) {
        sheet.show(t("This board is too small for {level}.", { level: name }), t("Take more rows or columns, or an easier level."), buttons);
      } else {
        const few = cars.length < 12;
        const more = !few && cars.filter((car) => car.len === 3).length < Math.min(MANY_TRUCKS, cars.length - 1);
        sheet.show(t("I can't find a puzzle at the {level} level.", { level: name }),
          `${t("{cars} on {n} squares have a lot of room, so the way out is easy.",
            { cars: count(cars.length, "car"), n: rows * cols })} ${
            more ? t("More trucks (3 squares long) fill the board better.")
              : few ? t("Add more cars in Settings, under My cars.") : t("Take a smaller board, or an easier level.")}`,
          [button("tryAgain", t("Try again")), ...(more ? [button("trucks", t("Use more trucks"), { main: true })] : [])]);
      }
    } else {
      sheet.show(maker.isTaking(level) ? t("Still looking…") : t("Making a new puzzle…"),
        maker.isTaking(level) ? t("Hard puzzles on a big board take a bit longer.") : t("This takes a few seconds."), buttons);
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
