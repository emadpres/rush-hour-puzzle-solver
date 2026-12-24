// The Solve tab: enter the board, then solve it with as little help as needed.
//
// phase "edit"  placing cars by hand
//       "play"  solving, with hints
//       "demo"  "Show everything" is playing the whole solution
//       "won"   the red car is out

import { parseGrid, toGrid, applyMove, isSolved, ESCAPING } from "./grid.js";
import {
  newGame, moreHelp, makeMove, undoMove, restart, directionOf, nextUnused,
} from "./game.js";
import { PALETTE, nameOf } from "./palette.js";
import { createBoard } from "./board-view.js";
import { findSolution } from "./solver-client.js";
import { load, save } from "./store.js";

const EXAMPLE = ["AA...B", "C..D.B", "CRRD.B", "C..D..", "E...FF", "E.GGG."];
const IDS = PALETTE.map((entry) => entry.id);
const DEMO_STEP = 1100; // milliseconds per move in "Show everything"

export function createSolveTab(root, settings) {
  root.innerHTML = `
    <div class="stage"><div class="board"></div></div>
    <div class="sheet">
      <p class="say" role="status" aria-live="polite"></p>
      <p class="note"></p>
      <div class="palette" role="group" aria-label="Car colours"></div>
      <div class="actions"></div>
    </div>`;
  const say = root.querySelector(".say");
  const note = root.querySelector(".note");
  const palette = root.querySelector(".palette");
  const actions = root.querySelector(".actions");

  let phase = "edit";
  let cars = [];
  let colour = ESCAPING;
  let undo = [];
  let message = null; // overrides the usual text once
  let busy = false;
  let game = null;
  let demo = null;
  let timer = 0;

  const board = createBoard(root.querySelector(".board"), {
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
    onMove(move) {
      play(makeMove(game, move));
    },
  });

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

  actions.addEventListener("click", (event) => {
    const button = event.target.closest("button");
    if (button && !button.disabled) commands[button.dataset.do]();
  });

  // ---------------------------------------------------------------- actions

  function edit(next) {
    undo = [...undo.slice(-49), cars];
    cars = next;
    message = null;
  }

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
      let result;
      try {
        result = await findSolution(asked);
      } catch {
        result = null;
      }
      busy = false;
      if (phase !== "edit" || cars !== asked) return render();
      if (!result) {
        message = "Something went wrong while solving. Please try again.";
      } else if (result.status === "unsolvable") {
        message = "This board can't be solved. Check that every car is in the right place.";
      } else {
        message = null;
        game = newGame(asked, result.moves);
        phase = isSolved(asked) ? "won" : "play";
      }
      render();
    },
    change() {
      phase = "edit";
      cars = game.cars;
      undo = [];
      message = null;
      render();
    },
    fresh() {
      phase = "edit";
      cars = [];
      undo = [];
      colour = ESCAPING;
      message = null;
      render();
    },
    hint() {
      game = moreHelp(game);
      render();
    },
    showAgain() {
      board.setCars(game.cars, { animate: false });
      setTimeout(render, 250);
    },
    moved() {
      play(makeMove(game, game.plan[0]));
    },
    undoMove() {
      play(undoMove(game));
    },
    again() {
      phase = "play";
      play(restart(game));
    },
    showAll() {
      phase = "demo";
      startDemo();
    },
    demoPause() {
      demo.playing = !demo.playing;
      if (demo.playing) timer = setTimeout(demoStep, 300);
      else clearTimeout(timer);
      render();
    },
    demoAgain() {
      startDemo();
    },
    myTurn() {
      clearTimeout(timer);
      demo = null;
      phase = "play";
      render({ animate: false });
    },
  };

  // Continues with a new game state, asking the solver again if the child
  // made a move of their own.
  async function play(next) {
    game = next;
    if (isSolved(game.cars)) phase = "won";
    render();
    if (game.plan !== null) return;

    const asked = game.cars;
    busy = true;
    render();
    let result = null;
    try {
      result = await findSolution(asked);
    } catch {
      // Handled below.
    }
    busy = false;
    if (game?.cars === asked && result?.status === "solved") {
      game = { ...game, plan: result.moves };
    }
    render();
  }

  function startDemo() {
    clearTimeout(timer);
    demo = { cars: game.cars, step: 0, playing: true };
    render({ animate: false });
    timer = setTimeout(demoStep, 700);
  }

  function demoStep() {
    if (!demo?.playing || demo.step >= game.plan.length) return;
    demo.cars = applyMove(demo.cars, game.plan[demo.step]);
    demo.step++;
    if (demo.step === game.plan.length) demo.playing = false;
    else timer = setTimeout(demoStep, DEMO_STEP);
    render();
  }

  // --------------------------------------------------------------- the text

  const button = (action, label, { main = false, off = false } = {}) =>
    `<button type="button" data-do="${action}" class="${main ? "main" : ""}" ${off ? "disabled" : ""}>${label}</button>`;
  const plural = (n, word) => `${n} ${word}${n === 1 ? "" : "s"}`;
  const capital = (text) => text[0].toUpperCase() + text.slice(1);

  function howTo(car, delta) {
    return `${plural(Math.abs(delta), "square")} ${directionOf(car, delta)}`;
  }

  const PROBLEMS = {
    "no-escaping-car": "Now add the red car. It goes in the row with the exit.",
    "escaping-car-wrong-row": "The red car must be in the row with the exit.",
    "escaping-car-vertical": "The red car must point towards the exit.",
  };

  // ------------------------------------------------------------- the screen

  function render(options) {
    ({ edit: renderEdit, play: renderPlay, demo: renderDemo, won: renderWon })[phase](options);
    root.dataset.phase = phase;
    save("solve", {
      phase: phase === "demo" ? "play" : phase,
      cars, colour, game,
    });
  }

  function show(text, small, buttons) {
    if (say.textContent !== text) say.textContent = text;
    note.textContent = small;
    note.hidden = !small;
    const html = buttons.join("");
    if (actions.dataset.html !== html) {
      const focused = document.activeElement?.dataset?.do;
      actions.innerHTML = html;
      actions.dataset.html = html;
      if (focused) actions.querySelector(`[data-do="${focused}"]`)?.focus();
    }
  }

  function renderEdit() {
    const { problems } = parseGrid(toGrid(cars));
    const problem = problems[0];
    board.setMode("edit");
    board.setCars(cars);
    board.setMarks({ wrong: cars.length ? problems.flatMap((p) => p.cells) : [] });

    for (const chip of palette.children) {
      chip.classList.toggle("used", cars.some((car) => car.id === chip.dataset.id));
      chip.setAttribute("aria-pressed", String(chip.dataset.id === colour));
    }
    palette.hidden = false;

    const text = message ?? (cars.length === 0
      ? "Copy your board: choose a colour, then drag over 2 or 3 squares."
      : problem
        ? PROBLEMS[problem.code] ?? "Something on this board isn't right."
        : `${plural(cars.length, "car")} on the board. Is that all of them?`);
    show(text, cars.length ? "Tap a car to remove it." : "", [
      button("undoEdit", "Undo", { off: undo.length === 0 }),
      cars.length ? button("clear", "Clear") : button("example", "Example"),
      button("solve", busy ? "Thinking…" : "Solve it", {
        main: true, off: busy || cars.length === 0 || problems.length > 0,
      }),
    ]);
  }

  function renderPlay({ animate = true } = {}) {
    palette.hidden = true;
    const next = game.plan?.[0];
    const car = next && game.cars.find((c) => c.id === next.id);
    const shown = car && game.hint === 3;

    board.setMode(shown || busy ? "watch" : "play");
    board.setCars(shown ? applyMove(game.cars, next) : game.cars, { animate });
    board.setMarks({
      glow: car && game.hint >= 1 ? car.id : null,
      target: car && game.hint === 2 ? { car, delta: next.delta } : null,
    });

    if (!car) {
      show(busy ? "Thinking…" : "I couldn't find a way out from here. Try Undo.", "", [
        button("undoMove", "Undo", { off: busy || game.past.length === 0 }),
        button("change", "Change board", { off: busy }),
      ]);
      return;
    }

    const toGo = `${plural(game.plan.length, "move")} to go.`;
    const texts = [
      `${toGo} Can you find the next one?`,
      `Look at the ${nameOf(car)}.`,
      `Move the ${nameOf(car)} ${howTo(car, next.delta)}.`,
      `Like this: ${nameOf(car)}, ${howTo(car, next.delta)}.`,
    ];
    const notes = [
      "Found it yourself? Slide the car here too.",
      "Which way could it go?",
      "Move it on your real board.",
      "Move it on your real board.",
    ];
    const buttons = game.hint < 2
      ? [
          button("undoMove", "Undo", { off: game.past.length === 0 }),
          button("hint", game.hint === 0 ? "Hint" : "More help", { main: true }),
        ]
      : [
          game.hint === 2 ? button("hint", "Show me") : button("showAgain", "Show again"),
          button("moved", "I moved it", { main: true }),
        ];
    const more = [button("change", "Change board")];
    if (settings.get().showEverything) more.push(button("showAll", "Show everything"));
    show(texts[game.hint], notes[game.hint],
      [...buttons, `<div class="more">${more.join("")}</div>`]);
  }

  function renderDemo({ animate = true } = {}) {
    palette.hidden = true;
    board.setMode("watch");
    board.setCars(demo.cars, { animate });
    const total = game.plan.length;
    const move = game.plan[demo.step - 1];
    const car = move && demo.cars.find((c) => c.id === move.id);
    board.setMarks({ glow: car?.id ?? null });
    const ended = demo.step === total;
    if (ended) board.driveOut(ESCAPING);
    show(
      ended ? "And the red car is out!"
        : car ? `${capital(nameOf(car))}, ${howTo(car, move.delta)}.`
          : "Watch the whole solution.",
      `Move ${demo.step} of ${total}`,
      [
        ended ? button("demoAgain", "Play again")
          : button("demoPause", demo.playing ? "Pause" : "Continue"),
        button("myTurn", "My turn", { main: true }),
      ]);
  }

  function renderWon() {
    palette.hidden = true;
    board.setMode("watch");
    board.setCars(game.cars);
    board.setMarks();
    board.driveOut(ESCAPING);
    const made = game.past.length;
    const helped = game.hintsUsed;
    show("The red car is out!",
      `${plural(made, "move")}, ${helped ? `${plural(helped, "hint")}` : "no hints"}.` +
        (made > game.solution.length ? ` It can be done in ${game.solution.length}.` : ""),
      [button("again", "Play again"), button("fresh", "New board", { main: true })]);
  }

  // -------------------------------------------------- carry on after closing

  function restore() {
    const saved = load("solve", null);
    if (!saved) return;
    try {
      const good = (list) => {
        const { cars: read, problems } = parseGrid(toGrid(list));
        return read.length === list.length &&
          problems.every((p) => p.code !== "not-a-car" && p.code !== "unknown-character");
      };
      if (!good(saved.cars)) return;
      cars = saved.cars;
      if (IDS.includes(saved.colour)) colour = saved.colour;
      if (saved.phase !== "edit" && saved.game && good(saved.game.cars)) {
        game = saved.game;
        phase = saved.phase === "won" ? "won" : "play";
      }
    } catch {
      cars = [];
      game = null;
      phase = "edit";
    }
  }

  restore();
  if (phase === "play" && game.plan === null) play(game);
  else render({ animate: false });

  return {
    refresh: () => render(),
    pause() {
      if (demo?.playing) commands.demoPause();
    },
  };
}
